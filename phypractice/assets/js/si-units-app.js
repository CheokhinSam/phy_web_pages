/**
 * si-units-app.js — 物理練習室：SI 單位換算與科學記號 互動介面
 * 流程：1. 選擇項目 → 2. 主題複習（文字說明＋方程式） → 3. 開始練習（全四選一）
 *
 * 所有題目生成、複習內容與判分一律呼叫 window.SIUnitsKit。
 */
(function () {
    'use strict';

    const Kit = window.SIUnitsKit;
    if (!Kit) return;

    const STORAGE_KEY = 'samphy_practice_si_v1';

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
            const diagramHtml = topic.diagram
                ? `<figure class="pp-review-diagram"><img src="${escapeHtml(topic.diagram.src)}" alt="${escapeHtml(topic.diagram.alt)}"></figure>`
                : '';
            card.innerHTML = `
                <div class="pp-review-head">
                    <span class="pp-review-num">${escapeHtml(topic.num)}</span>
                    <h2 class="pp-review-title">${escapeHtml(topic.title)}</h2>
                </div>
                <p class="pp-review-desc">${escapeHtml(topic.desc)}</p>
                ${diagramHtml}
                ${eqHtml}
            `;
            grid.appendChild(card);
        }

        el('ppStartPracticeBtn').textContent = `複習好了，開始練習（${state.count} 題） →`;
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
        el('ppQFormula').innerHTML = renderTex(q.promptTex, true);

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
        let msg = '表現很好，已經可以穩定拿分了。';
        if (pct < 60) msg = '建議先打開右上角「換算小抄」，再把錯題重練一次。';
        else if (pct < 90) msg = '觀念不錯，把答錯的那幾題再練一遍就更穩了。';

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

        // 步驟指示列（可回頭看選單或複習，也可直接跳到練習）
        document.querySelectorAll('.pp-step-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const target = btn.dataset.step;
                if (target === 'review') {
                    renderReviewForMode(state.mode);
                } else if (target === 'practice' && state.questions.length === 0) {
                    newStandardRound();
                }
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

        // 步驟 1：選項目 → 進入對應主題複習
        document.querySelectorAll('.pp-pick-card').forEach(card => {
            card.addEventListener('click', () => {
                state.mode = card.dataset.mode;
                renderReviewForMode(state.mode);
                setStep('review');
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
        });

        // 步驟 2：重選項目 / 複習完成開始練習
        el('ppBackToPickBtn').addEventListener('click', () => setStep('pick'));
        el('ppStartPracticeBtn').addEventListener('click', () => {
            newStandardRound();
            setStep('practice');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });

        // 步驟 3：換其他項目
        el('ppPracticePickBtn').addEventListener('click', () => setStep('pick'));
        el('ppChangeTopicBtn').addEventListener('click', () => setStep('pick'));

        // 小抄切換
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

        // 結算頁按鈕
        el('ppRetryWrongBtn').addEventListener('click', () => {
            startRound(state.wrongItems.slice(), true);
        });
        el('ppNewRoundBtn').addEventListener('click', newStandardRound);

        // 鍵盤操作：僅在步驟 3 作答時啟用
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

        // 一律先從「1. 選擇項目」開始
        renderReviewForMode(state.mode);
        setStep('pick');
    }

    init();
})();
