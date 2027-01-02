/**
 * Lab Shell — 全站虛擬實驗共用外殼行為
 *
 * 這一支只做「外殼」的事：右欄說明分頁、MathJax 重排、鍵盤提示。
 * 物理、場景、控制項、卡片仍然由各頁自己的 js_file 負責。
 * 版面與視覺在 /phylab/assets/css/lab-shell.css（搭配 _layouts/lab-shell.html）。
 */
var LabShell = (function () {
    'use strict';

    function typeset() {
        if (typeof window === 'undefined') return;
        if (window.MathJax && window.MathJax.typesetPromise) {
            window.MathJax.typesetPromise().catch(function () {});
            return;
        }
        if (typeof document === 'undefined' || document.getElementById('MathJax-script')) return;
        window.MathJax = window.MathJax || {
            tex: { inlineMath: [['$', '$'], ['\\(', '\\)']], processEscapes: true }
        };
        var s = document.createElement('script');
        s.id = 'MathJax-script';
        s.async = true;
        s.crossOrigin = 'anonymous';
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/mathjax/3.2.2/es5/tex-mml-chtml.min.js';
        document.head.appendChild(s);
    }

    function switchTab(tabId) {
        var btns = document.querySelectorAll('.ls-info .tab-btn');
        var panes = document.querySelectorAll('.ls-info .tab-pane');
        btns.forEach(function (b) {
            var on = b.getAttribute('data-tab') === tabId;
            b.classList.toggle('active', on);
            b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        panes.forEach(function (p) {
            p.classList.toggle('active', p.id === tabId);
        });
        typeset();
    }

    function stripTitleIcon() {
        if (typeof document === 'undefined') return;
        document.querySelectorAll('.ls-title').forEach(function (h) {
            var t = (h.textContent || '').replace(/^\s*[^\p{L}\p{N}\u3400-\u9fff]+\s*/u, '');
            if (t) h.textContent = t;
        });
    }

    // 自訂滑桿的已填比例（--ls-p），讓軌道左邊亮起來
    function syncRange(el) {
        if (!el || el.type !== 'range') return;
        var min = parseFloat(el.min);
        var max = parseFloat(el.max);
        var v = parseFloat(el.value);
        if (!isFinite(min)) min = 0;
        if (!isFinite(max)) max = 100;
        if (!isFinite(v)) v = min;
        var p = max > min ? ((v - min) / (max - min)) * 100 : 0;
        p = Math.max(0, Math.min(100, p));
        el.style.setProperty('--ls-p', p.toFixed(2) + '%');
    }

    function syncRanges(root) {
        if (typeof document === 'undefined') return;
        (root || document).querySelectorAll('input[type="range"]').forEach(syncRange);
    }

    function bindRangeSync() {
        if (typeof document === 'undefined') return;
        document.addEventListener('input', function (e) {
            if (e.target && e.target.type === 'range') syncRange(e.target);
        }, true);
        document.addEventListener('change', function (e) {
            if (e.target && e.target.type === 'range') syncRange(e.target);
        }, true);
        var panel = document.getElementById('controlPanel');
        if (panel && typeof MutationObserver !== 'undefined') {
            new MutationObserver(function () { syncRanges(panel); })
                .observe(panel, { childList: true, subtree: true });
        }
    }

    function applyThemeFromQuery() {
        if (typeof document === 'undefined' || !document.body) return 'a';
        var cl = document.body.classList;
        cl.remove('ls-theme-b', 'ls-theme-c', 'ls-theme-d', 'ls-accent-indigo');
        cl.add('ls-theme-a');
        document.documentElement.setAttribute('data-ls-theme', 'a');
        return 'a';
    }

    function drawerFocusables(drawer) {
        if (!drawer) return [];
        return Array.prototype.slice.call(drawer.querySelectorAll(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )).filter(function (el) {
            return el.offsetParent !== null || el === document.activeElement;
        });
    }

    function openDrawer(open) {
        if (typeof document === 'undefined') return;
        var drawer = document.getElementById('lsInfoDrawer');
        var backdrop = document.getElementById('lsInfoBackdrop');
        var btn = document.getElementById('lsInfoBtn');
        if (!drawer) return;
        var on = open !== false;
        drawer.classList.toggle('is-open', on);
        drawer.setAttribute('aria-hidden', on ? 'false' : 'true');
        if (backdrop) backdrop.classList.toggle('is-open', on);
        if (btn) btn.setAttribute('aria-expanded', on ? 'true' : 'false');
        // 焦點留在抽屜裡：背景（頂欄與主區）不可聚焦、也不被讀屏
        var bg = [document.querySelector('.ls-topbar'), document.querySelector('.ls-main')];
        bg.forEach(function (el) {
            if (!el) return;
            if (on) {
                el.setAttribute('inert', '');
                el.setAttribute('aria-hidden', 'true');
            } else {
                el.removeAttribute('inert');
                el.removeAttribute('aria-hidden');
            }
        });
        if (on) {
            typeset();
            var close = document.getElementById('lsInfoClose');
            if (close) close.focus();
        } else if (btn) {
            btn.focus();
        }
    }

    function bindDrawer() {
        if (typeof document === 'undefined') return;
        var btn = document.getElementById('lsInfoBtn');
        var close = document.getElementById('lsInfoClose');
        var backdrop = document.getElementById('lsInfoBackdrop');
        if (btn) btn.addEventListener('click', function () {
            var d = document.getElementById('lsInfoDrawer');
            openDrawer(!(d && d.classList.contains('is-open')));
        });
        if (close) close.addEventListener('click', function () { openDrawer(false); });
        if (backdrop) backdrop.addEventListener('click', function () { openDrawer(false); });
        document.addEventListener('keydown', function (e) {
            var d = document.getElementById('lsInfoDrawer');
            var isOpen = d && d.classList.contains('is-open');
            if (!isOpen) return;
            if (e.key === 'Escape') { openDrawer(false); return; }
            if (e.key === 'Tab') {
                var list = drawerFocusables(d);
                if (!list.length) return;
                var first = list[0], last = list[list.length - 1];
                if (e.shiftKey && (document.activeElement === first || !d.contains(document.activeElement))) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && (document.activeElement === last || !d.contains(document.activeElement))) {
                    e.preventDefault();
                    first.focus();
                }
            }
        });
    }

    function bindDockToggle() {
        if (typeof document === 'undefined') return;
        var btn = document.getElementById('lsToggleDock');
        var app = document.querySelector('.ls-app');
        if (!btn || !app) return;
        btn.addEventListener('click', function () {
            var hidden = app.classList.toggle('is-dock-hidden');
            btn.setAttribute('aria-pressed', hidden ? 'true' : 'false');
            var label = btn.querySelector('.ls-btn-text');
            if (label) label.textContent = hidden ? '顯示控制' : '投影模式';
            else btn.textContent = hidden ? '顯示控制' : '投影模式';
            setTimeout(function () {
                window.dispatchEvent(new Event('resize'));
            }, 30);
        });
    }

    function bindProjControls() {
        if (typeof document === 'undefined') return;
        var pStart = document.getElementById('lsProjStart');
        var pReset = document.getElementById('lsProjReset');
        var panel = document.getElementById('controlPanel');

        function getStartBtn() {
            return document.getElementById('startBtn') || document.getElementById('cmStart');
        }
        function getResetBtn() {
            return document.getElementById('resetBtn') || document.getElementById('cmReset');
        }
        function syncProjStart() {
            if (!pStart) return;
            var src = getStartBtn();
            if (!src) return;
            var running = src.classList.contains('is-running') || /暫停/.test(src.textContent || '');
            pStart.classList.toggle('is-running', running);
            var label = pStart.querySelector('.ls-btn-text');
            if (label) label.textContent = running ? '暫停' : '開始';
            else pStart.textContent = running ? '暫停' : '開始';
        }

        if (pStart) pStart.addEventListener('click', function () {
            var src = getStartBtn();
            if (src) src.click();
            syncProjStart();
        });
        if (pReset) pReset.addEventListener('click', function () {
            var src = getResetBtn();
            if (src) src.click();
            syncProjStart();
        });
        if (panel && typeof MutationObserver !== 'undefined') {
            new MutationObserver(syncProjStart).observe(panel, {
                childList: true, subtree: true, attributes: true, attributeFilter: ['class'],
            });
        }
        document.addEventListener('keydown', function (e) {
            var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
            if (tag === 'input' || tag === 'select' || tag === 'textarea' || (e.target && e.target.isContentEditable)) return;
            var drawer = document.getElementById('lsInfoDrawer');
            if (drawer && drawer.classList.contains('is-open')) return;
            if (e.code === 'Space') {
                var src = getStartBtn();
                if (src) {
                    e.preventDefault();
                    src.click();
                    syncProjStart();
                }
            } else if ((e.key === 'r' || e.key === 'R') && !e.metaKey && !e.ctrlKey && !e.altKey) {
                var rst = getResetBtn();
                if (rst) {
                    e.preventDefault();
                    rst.click();
                    syncProjStart();
                }
            }
        });
        setTimeout(syncProjStart, 150);
    }

    function init() {
        applyThemeFromQuery();
        stripTitleIcon();
        bindRangeSync();
        bindDockToggle();
        bindProjControls();
        bindDrawer();
        syncRanges();
        var root = document.querySelector('.ls-info');
        if (root) {
            var btns = root.querySelectorAll('.tab-btn');
            btns.forEach(function (b) {
                b.addEventListener('click', function () {
                    switchTab(b.getAttribute('data-tab'));
                });
            });
            // 舊頁面的 inline onclick 仍可能呼叫全域 switchTab
            if (typeof window !== 'undefined' && typeof window.switchTab !== 'function') {
                window.switchTab = function (tabId) { switchTab(tabId); };
            }
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', typeset);
            } else {
                typeset();
            }
        }
        // 表格橫向捲動容器（抽屜內寬表格需橫向捲動）
        document.querySelectorAll('.lab-markdown-content table').forEach(function (t) {
            if (t.parentElement && t.parentElement.classList.contains('table-scroll')) return;
            var box = document.createElement('div');
            box.className = 'table-scroll';
            t.parentNode.insertBefore(box, t);
            box.appendChild(t);
        });
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init);
        } else {
            init();
        }
    }

    return {
        applyThemeFromQuery: applyThemeFromQuery,
        switchTab: switchTab,
        typeset: typeset,
        syncRange: syncRange,
        syncRanges: syncRanges,
        openDrawer: openDrawer,
        init: init,
    };
})();
