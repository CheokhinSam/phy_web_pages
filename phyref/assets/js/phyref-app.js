/**
 * phyref-app.js — 物理公式圖譜互動介面
 * 支援：互動關聯圖譜（SVG 連線＋HTML KaTeX 節點）＋ 公式卡片目錄 ＋ 變數即時移項 ＋ 站內直達
 */
(function () {
    'use strict';

    const Data = window.PhyRefData;
    if (!Data) return;

    // 決定性圖譜座標（810 × 760，4 欄 × 8 列，間距零重疊）
    // 欄 x: 16, 214, 412, 610（寬 184，欄距 14）
    // 列 y: 20, 108, 196, 284, 372, 460, 548, 636（高 68，列距 20）
    const NODE_POS = {
        // 第 1 列 (y=20)
        'kin-v-t':        { x: 16,  y: 20 },
        'friction':       { x: 214, y: 20 },
        'lorentz-force':  { x: 412, y: 20 },
        'coulomb':        { x: 610, y: 20 },

        // 第 2 列 (y=108)
        'kin-x-t':        { x: 16,  y: 108 },
        'newton-2':       { x: 214, y: 108 },
        'work-def':       { x: 412, y: 108 },
        'kinetic-energy': { x: 610, y: 108 },

        // 第 3 列 (y=196)
        'kin-v2':         { x: 16,  y: 196 },
        'momentum':       { x: 214, y: 196 },
        'heat-capacity':  { x: 610, y: 196 },

        // 第 4 列 (y=284)
        'centripetal':    { x: 214, y: 284 },
        'gravitation':    { x: 412, y: 284 },
        'kepler-3':       { x: 610, y: 284 },

        // 第 5 列 (y=372)
        'wave-speed':     { x: 16,  y: 372 },
        'spring-period':  { x: 214, y: 372 },
        'snell-law':      { x: 412, y: 372 },
        'thin-lens':      { x: 610, y: 372 },

        // 第 6 列 (y=460)
        'standing-wave':  { x: 16,  y: 460 },
        'pendulum-period':{ x: 214, y: 460 },
        'double-slit':    { x: 412, y: 460 },
        'ideal-gas':      { x: 610, y: 460 },

        // 第 7 列 (y=548)
        'resistivity':    { x: 16,  y: 548 },
        'ohm-law':        { x: 214, y: 548 },
        'electric-power': { x: 412, y: 548 },

        // 第 8 列 (y=636)
        'photon-energy':  { x: 16,  y: 636 },
        'faraday-law':    { x: 214, y: 636 },
        'transformer':    { x: 412, y: 636 },
        'photoelectric':  { x: 610, y: 636 },
    };

    const NODE_W = 184;
    const NODE_H = 68;

    const state = {
        view: 'map',
        theme: 'all',
        query: '',
        selectedId: Data.FORMULAS[0].id,
        selectedTarget: Data.FORMULAS[0].rearrangements[0].target,
    };

    const el = id => document.getElementById(id);

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function renderTex(tex, displayMode) {
        if (typeof window.katex !== 'undefined') {
            return window.katex.renderToString(tex, { throwOnError: false, displayMode: !!displayMode });
        }
        return tex;
    }

    function renderThemeBar() {
        const bar = el('prThemeBar');
        const allBtn = `<button type="button" class="pr-theme-chip${state.theme === 'all' ? ' is-active' : ''}" data-theme="all" style="--chip-color:#4338ca;"><span class="pr-theme-dot"></span>全部主題（${Data.FORMULAS.length}）</button>`;
        const chips = Data.THEMES.map(t => {
            const cnt = Data.FORMULAS.filter(f => f.theme === t.id).length;
            const active = state.theme === t.id ? ' is-active' : '';
            return `<button type="button" class="pr-theme-chip${active}" data-theme="${t.id}" style="--chip-color:${t.color};"><span class="pr-theme-dot"></span>${escapeHtml(t.name)}（${cnt}）</button>`;
        }).join('');
        bar.innerHTML = allBtn + chips;

        bar.querySelectorAll('.pr-theme-chip').forEach(btn => {
            btn.addEventListener('click', () => {
                state.theme = btn.dataset.theme;
                renderThemeBar();
                renderMainStage();
            });
        });
    }

    function selectFormula(id, scrollInspector) {
        const f = Data.getFormula(id);
        if (!f) return;
        state.selectedId = f.id;
        state.selectedTarget = f.rearrangements[0].target;
        try { window.history.replaceState(null, '', '#' + f.id); } catch (e) {}
        renderMainStage();
        renderInspector();
        if (scrollInspector && window.innerWidth <= 960) {
            el('prInspector').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    function renderMap() {
        const svg = el('prMapSvg');
        const nodesHost = el('prMapNodes');
        const filtered = Data.searchFormulas(state.query, state.theme);
        const visibleIds = new Set(filtered.map(f => f.id));

        const rel = Data.getRelated(state.selectedId);
        const neighborIds = new Set([state.selectedId]);
        rel.incoming.forEach(x => neighborIds.add(x.formula.id));
        rel.outgoing.forEach(x => neighborIds.add(x.formula.id));

        const hasFocus = visibleIds.has(state.selectedId);

        let defs = `<defs>
            <marker id="pr-arr" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
                <path d="M0,0.5 L6.5,3 L0,5.5 Z" fill="#94a3b8"/>
            </marker>
            <marker id="pr-arr-hi" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
                <path d="M0,0.5 L6.5,3 L0,5.5 Z" fill="#4338ca"/>
            </marker>
        </defs>`;

        let edgesSvg = '';
        Data.EDGES.forEach(e => {
            const p1 = NODE_POS[e.from], p2 = NODE_POS[e.to];
            if (!p1 || !p2) return;
            const bothVis = visibleIds.has(e.from) && visibleIds.has(e.to);
            const isHi = e.from === state.selectedId || e.to === state.selectedId;
            const dimmed = !bothVis || (hasFocus && !isHi);

            const x1 = p1.x + NODE_W / 2, y1 = p1.y + NODE_H / 2;
            const x2 = p2.x + NODE_W / 2, y2 = p2.y + NODE_H / 2;
            const stroke = isHi ? '#4338ca' : '#94a3b8';
            const sw = isHi ? 2.2 : 1.25;

            edgesSvg += `<line class="pr-map-edge${dimmed ? ' is-dimmed' : ''}${isHi ? ' is-highlight' : ''}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="${sw}"/>`;
        });
        svg.innerHTML = defs + edgesSvg;

        nodesHost.innerHTML = '';
        Data.FORMULAS.forEach(f => {
            const pos = NODE_POS[f.id];
            if (!pos) return;
            const theme = Data.getTheme(f.theme);
            const color = theme ? theme.color : '#4338ca';
            const isSel = f.id === state.selectedId;
            const isVis = visibleIds.has(f.id);
            const dimmed = !isVis || (hasFocus && !neighborIds.has(f.id));

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `pr-map-node-card${isSel ? ' is-selected' : ''}${dimmed ? ' is-dimmed' : ''}`;
            btn.style.left = `${pos.x}px`;
            btn.style.top = `${pos.y}px`;
            btn.style.width = `${NODE_W}px`;
            btn.style.height = `${NODE_H}px`;
            btn.style.setProperty('--node-color', color);
            btn.dataset.fid = f.id;
            btn.innerHTML = `
                <span class="pr-map-node-title">${escapeHtml(f.title)}</span>
                <span class="pr-map-node-math">${renderTex(f.nodeTex, false)}</span>
            `;
            btn.addEventListener('click', () => selectFormula(f.id, true));
            nodesHost.appendChild(btn);
        });

        el('prMapHint').textContent = filtered.length === Data.FORMULAS.length
            ? '點選任一公式節點，可高亮相關聯的推導路徑並在右側即時移項檢視。'
            : `目前篩選顯示 ${filtered.length} 個公式節點；點選任一節點可在右側檢視詳情。`;
    }

    function renderGrid() {
        const wrap = el('prGridView');
        const items = Data.searchFormulas(state.query, state.theme);
        if (items.length === 0) {
            wrap.innerHTML = `<div class="pr-empty">找不到符合「${escapeHtml(state.query)}」的公式，試著換個關鍵字或清除篩選。</div>`;
            return;
        }
        wrap.innerHTML = items.map(f => {
            const theme = Data.getTheme(f.theme);
            const color = theme ? theme.color : '#4338ca';
            const sel = f.id === state.selectedId ? ' is-selected' : '';
            const linkCount = (f.labLinks ? f.labLinks.length : 0) + (f.practiceLinks ? f.practiceLinks.length : 0);
            return `<button type="button" class="pr-formula-card${sel}" data-fid="${f.id}" style="--card-color:${color};">
                <div class="pr-fc-top">
                    <span class="pr-fc-theme">${escapeHtml(theme ? theme.name : '')}</span>
                    <span class="pr-fc-links">${linkCount} 個站內資源</span>
                </div>
                <h2 class="pr-fc-title">${escapeHtml(f.title)}</h2>
                <div class="pr-fc-math">${renderTex(f.mainTex, false)}</div>
            </button>`;
        }).join('');

        wrap.querySelectorAll('.pr-formula-card').forEach(card => {
            card.addEventListener('click', () => selectFormula(card.dataset.fid, true));
        });
    }

    function renderMainStage() {
        el('prMapView').hidden = state.view !== 'map';
        el('prGridView').hidden = state.view !== 'grid';
        el('prViewMapBtn').classList.toggle('is-active', state.view === 'map');
        el('prViewGridBtn').classList.toggle('is-active', state.view === 'grid');
        if (state.view === 'map') renderMap();
        else renderGrid();
    }

    function renderInspector() {
        const f = Data.getFormula(state.selectedId) || Data.FORMULAS[0];
        const theme = Data.getTheme(f.theme);
        const color = theme ? theme.color : '#4338ca';
        const panel = el('prInspector');
        panel.style.setProperty('--insp-color', color);

        const activeRearr = f.rearrangements.find(r => r.target === state.selectedTarget) || f.rearrangements[0];
        const varButtons = f.rearrangements.map(r =>
            `<button type="button" class="pr-var-btn${r.target === activeRearr.target ? ' is-active' : ''}" data-target="${escapeHtml(r.target)}">${renderTex(r.labelTex, false)}</button>`
        ).join('');

        const symRows = (f.symbols || []).map(s =>
            `<tr class="${s.key === activeRearr.target ? 'is-active' : ''}"><td class="mono">${renderTex(s.symTex, false)}</td><td>${escapeHtml(s.name)}</td><td class="mono">${escapeHtml(s.unit)}</td></tr>`
        ).join('');

        const rel = Data.getRelated(f.id);
        const relItems = [
            ...rel.incoming.map(x => ({ f: x.formula, label: `← ${x.formula.title}` })),
            ...rel.outgoing.map(x => ({ f: x.formula, label: `→ ${x.formula.title}` })),
        ];
        const relHtml = relItems.length > 0
            ? `<div><p class="pr-sec-label">關聯公式</p><div class="pr-rel-chips">${relItems.map(r => `<button type="button" class="pr-rel-btn" data-jump="${r.f.id}">${escapeHtml(r.label)}</button>`).join('')}</div></div>`
            : '';

        const links = [
            ...(f.labLinks || []).map(l => `<a href="${escapeHtml(l.url)}" class="pr-jump-link is-lab"><span>實驗室：${escapeHtml(l.title)}</span><span>→</span></a>`),
            ...(f.practiceLinks || []).map(l => `<a href="${escapeHtml(l.url)}" class="pr-jump-link is-practice"><span>練習室：${escapeHtml(l.title)}</span><span>→</span></a>`),
        ];
        const linksHtml = links.length > 0
            ? `<div class="pr-action-links">${links.join('')}</div>`
            : '';

        panel.innerHTML = `
            <div class="pr-insp-head">
                <span class="pr-insp-theme">${escapeHtml(theme ? `${theme.en} · ${theme.name}` : '')}</span>
                <h2 class="pr-insp-title">${escapeHtml(f.title)}</h2>
                <p class="pr-insp-summary">${escapeHtml(f.summary)}</p>
            </div>

            <div class="pr-rearrange-box">
                <p class="pr-rearrange-label">點選變數，即時移項解出：</p>
                <div class="pr-var-pills">${varButtons}</div>
                <div class="pr-insp-formula">${renderTex(activeRearr.tex, true)}</div>
            </div>

            <div>
                <p class="pr-sec-label">符號與 SI 單位</p>
                <table class="pr-sym-table">
                    <thead><tr><th>符號</th><th>物理量</th><th>單位</th></tr></thead>
                    <tbody>${symRows}</tbody>
                </table>
            </div>

            <div class="pr-cond-box"><strong>適用條件：</strong>${escapeHtml(f.conditions)}</div>
            <div class="pr-pitfall-box"><strong>常見誤用：</strong>${escapeHtml(f.pitfalls)}</div>
            ${relHtml}
            ${linksHtml}
        `;

        panel.querySelectorAll('.pr-var-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                state.selectedTarget = btn.dataset.target;
                renderInspector();
            });
        });

        panel.querySelectorAll('.pr-rel-btn').forEach(btn => {
            btn.addEventListener('click', () => selectFormula(btn.dataset.jump, false));
        });
    }

    function init() {
        const hashId = window.location.hash.replace(/^#/, '');
        if (hashId && Data.getFormula(hashId)) {
            const f = Data.getFormula(hashId);
            state.selectedId = f.id;
            state.selectedTarget = f.rearrangements[0].target;
        }

        el('prViewMapBtn').addEventListener('click', () => { state.view = 'map'; renderMainStage(); });
        el('prViewGridBtn').addEventListener('click', () => { state.view = 'grid'; renderMainStage(); });

        const searchInput = el('prSearchInput');
        searchInput.addEventListener('input', e => {
            state.query = e.target.value;
            renderMainStage();
        });

        document.addEventListener('keydown', e => {
            if (e.key === '/' && document.activeElement !== searchInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
                e.preventDefault();
                searchInput.focus();
            }
        });

        renderThemeBar();
        renderMainStage();
        renderInspector();
    }

    init();
})();
