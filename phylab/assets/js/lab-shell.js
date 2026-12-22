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
        if (typeof window !== 'undefined' && window.MathJax && window.MathJax.typesetPromise) {
            window.MathJax.typesetPromise().catch(function () {});
        }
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
        if (typeof location === 'undefined' || typeof document === 'undefined') return '';
        var q;
        try { q = new URLSearchParams(location.search); } catch (e) { return ''; }
        var map = {
            a: 'a', textbook: 'a', 教科書: 'a',
            b: 'b', instrument: 'b', 儀器: 'b',
            c: 'c', magazine: 'c', 雜誌: 'c',
            d: 'd', obsidian: 'd', 深色: 'd',
        };
        var raw = (q.get('theme') || '').toLowerCase();
        var t = map[raw] || '';
        if (t) {
            document.body.classList.add('ls-theme-' + t);
            document.documentElement.setAttribute('data-ls-theme', t);
        }
        return t;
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

    function init() {
        applyThemeFromQuery();
        stripTitleIcon();
        bindRangeSync();
        bindDrawer();
        syncRanges();
        var root = document.querySelector('.ls-info');
        if (!root) return;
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
        // 表格橫向捲動容器（深色外殼下仍需要）
        document.querySelectorAll('.lab-markdown-content table').forEach(function (t) {
            if (t.parentElement && t.parentElement.classList.contains('table-scroll')) return;
            var box = document.createElement('div');
            box.className = 'table-scroll';
            t.parentNode.insertBefore(box, t);
            box.appendChild(t);
        });
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', typeset);
        } else {
            typeset();
        }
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
