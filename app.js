/* ==========================================================================
   作战台交互层 · app.js (vanilla, zero dependency)
   功能：主题切换 · 标签路由 · 命令面板(⌘K) · 表格排序/筛选 · 一键复制 · 键盘快捷键
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }

  var TABS = $$('.main-tab[data-tab]').map(function (b) { return b.getAttribute('data-tab'); });
  if (!TABS.length) TABS = ['overview', 'acc1', 'acc2', 'acc3', 'levels'];
  var IS_PUBLIC = doc.documentElement.getAttribute('data-site') === 'public';
  var IS_DAY_PAGE = !!$('#pane-overview');
  var IS_INDEX = !!$('.m-pane');

  /* ---------------------------------------------------------------- toast */
  var toastEl = null, toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = doc.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      doc.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-show'); }, 1700);
  }

  /* ---------------------------------------------------------------- theme */
  function currentTheme() {
    return root.getAttribute('data-theme') ||
      (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }
  function syncThemeBtn() {
    $$('[data-act="theme"] .theme-ico').forEach(function (el) { el.textContent = currentTheme() === 'dark' ? '☀' : '☾'; });
  }
  function setTheme(t) {
    root.setAttribute('data-theme', t);
    try { localStorage.setItem('sd-theme', t); } catch (e) { /* private mode */ }
    syncThemeBtn();
  }
  function toggleTheme() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    setTheme(next);
    toast(next === 'dark' ? '已切换深色主题' : '已切换浅色主题');
  }

  /* ----------------------------------------------------------------- tabs */
  function switchTab(tabId, opts) {
    if (TABS.indexOf(tabId) === -1) return;
    $$('.tab-pane').forEach(function (p) { p.classList.toggle('active', p.id === 'pane-' + tabId); });
    $$('.main-tab').forEach(function (b) {
      var on = b.getAttribute('data-tab') === tabId;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (history.replaceState) history.replaceState(null, '', '#' + tabId);
    if (!(opts && opts.noScroll)) window.scrollTo(0, 0);
    updateToTop();
  }

  function activeTabId() {
    var p = $('.tab-pane.active');
    return p ? p.id.replace('pane-', '') : 'overview';
  }

  /* -------------------------------------------------------------- drawers */
  function setRowOpen(tr, open) {
    var next = tr.nextElementSibling;
    if (!next || !next.classList.contains('drawer-row')) return;
    tr.classList.toggle('is-open', open);
    next.classList.toggle('is-open', open);
    tr.setAttribute('aria-expanded', open ? 'true' : 'false');
    var btn = $('.expand-btn', tr);
    if (btn) {
      if (!btn.dataset.orig) btn.dataset.orig = btn.textContent;
      btn.textContent = open ? '收起 ▴' : btn.dataset.orig;
    }
  }
  function toggleRow(tr) { setRowOpen(tr, !tr.classList.contains('is-open')); }

  function toggleAllDrawersInActivePane() {
    var pane = $('.tab-pane.active');
    if (!pane) return;
    var rows = $$('tr.summary-row', pane).filter(function (tr) {
      var n = tr.nextElementSibling;
      return tr.style.display !== 'none' && n && n.classList.contains('drawer-row');
    });
    if (!rows.length) { toast('当前页没有可展开的明细'); return; }
    var openAll = rows.some(function (tr) { return !tr.classList.contains('is-open'); });
    rows.forEach(function (tr) { setRowOpen(tr, openAll); });
    toast(openAll ? '已展开全部明细' : '已收起全部明细');
  }

  /* -------------------------------------------------------------- filters */
  function ensureEmptyRow(tbody) {
    var er = $('tr.empty-row', tbody);
    if (!er) {
      er = doc.createElement('tr');
      er.className = 'empty-row';
      er.style.display = 'none';
      var td = doc.createElement('td');
      td.colSpan = 99;
      td.className = 'empty-state';
      td.textContent = '没有符合条件的标的，试试切换筛选或清空搜索';
      er.appendChild(td);
      tbody.appendChild(er);
    }
    return er;
  }
  function refreshEmpty(tbody, rowSel) {
    if (!tbody) return;
    var er = ensureEmptyRow(tbody);
    var any = $$(rowSel, tbody).some(function (r) { return r.style.display !== 'none'; });
    er.style.display = any ? 'none' : '';
  }
  function setActivePill(cls, btn) {
    $$('.' + cls).forEach(function (b) { b.classList.remove('active'); });
    if (btn) btn.classList.add('active');
  }
  function hideDrawerOf(row) {
    var next = row.nextElementSibling;
    row.classList.remove('is-open');
    if (next && next.classList.contains('drawer-row')) next.classList.remove('is-open');
  }

  function filterRot(qType, btn) {
    setActivePill('rot-pill', btn);
    $$('tr.rot-row').forEach(function (row) {
      var show;
      if (qType === 'ALL') show = true;
      else if (qType === 'FOCUS') show = row.getAttribute('data-focus') === '1';
      else if (qType === 'UNHELD') show = row.getAttribute('data-unheld') === '1';
      else show = row.getAttribute('data-quad') === qType;
      row.style.display = show ? '' : 'none';
      if (!show) hideDrawerOf(row);
    });
    refreshEmpty($('#rotTbody'), 'tr.rot-row');
  }

  function filterOpt(oType, btn) {
    setActivePill('opt-pill', btn);
    $$('tr.opt-row').forEach(function (row) {
      var show = oType === 'ALL' || row.getAttribute('data-ogrp') === oType;
      row.style.display = show ? '' : 'none';
      if (!show) hideDrawerOf(row);
    });
    var any = $$('tr.opt-row')[0];
    if (any) refreshEmpty(any.parentNode, 'tr.opt-row');
  }

  var curGrp = 'ALL';
  var allExpanded = false;

  function toggleLevelGroup(rkey, tr) {
    var open = !tr.classList.contains('is-open');
    tr.classList.toggle('is-open', open);
    $$('tr.lvl-sub-row[data-parent="' + rkey + '"]').forEach(function (sub) { sub.classList.toggle('is-open', open); });
  }
  function toggleAllLevels() {
    allExpanded = !allExpanded;
    var b = $('#expandAllBtn');
    if (b) b.textContent = allExpanded ? '收起全部倍股与指标' : '展开全部倍股与指标';
    applyLvlFilter();
  }
  function filterGrp(g, btn) {
    curGrp = g;
    setActivePill('grp-pill', btn);
    applyLvlFilter();
  }
  function applyLvlFilter() {
    var inp = $('#lvlSearch');
    var q = ((inp && inp.value) || '').trim().toUpperCase();
    $$('tr.lvl-mother').forEach(function (mRow) {
      var rkey = mRow.getAttribute('data-rkey');
      var gOk = curGrp === 'ALL' || mRow.getAttribute('data-group') === curGrp;
      var sOk = !q || mRow.getAttribute('data-search').indexOf(q) !== -1;
      var showMother = gOk && sOk;
      mRow.style.display = showMother ? '' : 'none';
      var shouldOpen = showMother && (allExpanded || q.length > 0);
      mRow.classList.toggle('is-open', shouldOpen);
      $$('tr.lvl-sub-row[data-parent="' + rkey + '"]').forEach(function (sub) {
        sub.style.display = showMother ? '' : 'none';
        sub.classList.toggle('is-open', shouldOpen);
      });
    });
    refreshEmpty($('#lvlTbody'), 'tr.lvl-mother');
  }

  function pickMonth(id) {
    $$('.m-pane').forEach(function (p) { p.style.display = p.id === id ? '' : 'none'; });
    $$('.tab-btn[id^="b-m-"]').forEach(function (b) { b.classList.toggle('active', b.id === 'b-' + id); });
    try { sessionStorage.setItem('sd-month', id); } catch (e) { /* ignore */ }
  }

  /* -------------------------------------------------------------- sorting */
  function cellNumber(td) {
    if (!td) return null;
    var m = (td.textContent || '').replace(/,/g, '').match(/[-+−]?\$?\s?\d+(?:\.\d+)?/);
    if (!m) return null;
    return parseFloat(m[0].replace('−', '-').replace('$', '').replace(/\s/g, ''));
  }
  function rowGroups(tb) {
    var groups = [], cur = null;
    $$('tr', tb).forEach(function (tr) {
      if (tr.classList.contains('empty-row')) return;
      if (tr.classList.contains('summary-row') || !cur) { cur = [tr]; groups.push(cur); }
      else cur.push(tr);
    });
    return groups;
  }
  function sortTable(tbl, col, th) {
    var tb = tbl.tBodies[0];
    var groups = rowGroups(tb);
    groups.forEach(function (g, i) { if (g[0].dataset.oi === undefined) g[0].dataset.oi = i; });
    var cur = th.classList.contains('sort-desc') ? 'desc' : th.classList.contains('sort-asc') ? 'asc' : 'none';
    var next = cur === 'none' ? 'desc' : cur === 'desc' ? 'asc' : 'none';
    $$('th', tbl).forEach(function (h) { h.classList.remove('sort-asc', 'sort-desc'); });
    if (next !== 'none') th.classList.add('sort-' + next);
    groups.sort(function (a, b) {
      if (next === 'none') return (+a[0].dataset.oi) - (+b[0].dataset.oi);
      var ta = a[0].cells[col], tb2 = b[0].cells[col];
      var na = cellNumber(ta), nb = cellNumber(tb2), r;
      if (na !== null && nb !== null) r = na - nb;
      else r = (ta ? ta.textContent : '').localeCompare(tb2 ? tb2.textContent : '', 'zh');
      return next === 'asc' ? r : -r;
    });
    var er = $('tr.empty-row', tb);
    groups.forEach(function (g) { g.forEach(function (tr) { tb.insertBefore(tr, er || null); }); });
  }
  function initSortable() {
    $$('table.data-tbl').forEach(function (tbl) {
      var tb = tbl.tBodies[0];
      if (!tb || !$('tr.summary-row', tb) || tbl.closest('.two-col')) return;
      $$('thead th', tbl).forEach(function (th, i) {
        if (!th.textContent.trim()) return;
        th.classList.add('is-sortable');
        th.setAttribute('title', '点击排序');
        th.addEventListener('click', function () { sortTable(tbl, i, th); });
      });
    });
  }

  /* ----------------------------------------------------------------- copy */
  function copyText(text, el) {
    function done() {
      toast('已复制：' + (text.length > 42 ? text.slice(0, 42) + '…' : text));
      if (el) { el.classList.add('is-copied'); setTimeout(function () { el.classList.remove('is-copied'); }, 1400); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text); done(); });
    } else { legacyCopy(text); done(); }
  }
  function legacyCopy(text) {
    var ta = doc.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    doc.body.appendChild(ta); ta.select();
    try { doc.execCommand('copy'); } catch (e) { /* ignore */ }
    doc.body.removeChild(ta);
  }
  doc.addEventListener('click', function (e) {
    var cmd = e.target.closest && e.target.closest('.cmd-strip');
    if (cmd) {
      var raw = (cmd.firstElementChild || cmd).textContent.trim();
      var i = raw.search(/[：:]\s*\S/);
      copyText(i > -1 ? raw.slice(i + 1).trim() : raw, cmd);
      return;
    }
    var pill = e.target.closest && e.target.closest('.ev-pill[data-tip]');
    $$('.ev-pill.is-open').forEach(function (p) { if (p !== pill) p.classList.remove('is-open'); });
    if (pill) pill.classList.toggle('is-open');
  });

  /* ---------------------------------------------------- command palette */
  var palEl = null, palInput = null, palList = null, palItems = [], palSel = 0, palIndex = null;
  var TAB_LABEL = {};

  function readTabLabels() {
    $$('.main-tab').forEach(function (b) {
      TAB_LABEL[b.getAttribute('data-tab')] = (b.getAttribute('data-label') || b.textContent).replace(/\s+/g, ' ').replace(/^\d\s*/, '').trim();
    });
  }

  function gotoRow(tr, tabId) {
    switchTab(tabId, { noScroll: true });
    if (tr.style.display === 'none') {
      var pane = $('#pane-' + tabId);
      var all = pane && $$('.tab-btn[onclick*="\'ALL\'"]', pane)[0];
      if (all) all.click();
      if (tr.style.display === 'none') tr.style.display = '';
    }
    var parent = tr.getAttribute('data-parent');
    if (parent) { var m = $('tr.lvl-mother[data-rkey="' + parent + '"]'); if (m) tr = m; }
    if (!tr.classList.contains('is-open')) {
      if (tr.classList.contains('lvl-mother')) toggleLevelGroup(tr.getAttribute('data-rkey'), tr);
      else toggleRow(tr);
    }
    setTimeout(function () {
      tr.scrollIntoView({ block: 'center', behavior: 'smooth' });
      tr.classList.remove('is-flash'); void tr.offsetWidth; tr.classList.add('is-flash');
    }, 30);
  }

  function buildPaletteIndex() {
    var items = [];
    function act(label, sub, run) { items.push({ g: '操作', label: label, sub: sub, keys: label.toUpperCase(), run: run }); }

    act('切换深色 / 浅色主题', 'T', toggleTheme);
    if (IS_DAY_PAGE) {
      readTabLabels();
      TABS.forEach(function (t, i) {
        items.push({ g: '页面', label: TAB_LABEL[t] || t, sub: String(i + 1), keys: (TAB_LABEL[t] || t).toUpperCase(), run: function () { switchTab(t); } });
      });
      act('展开 / 收起当前页全部明细', 'E', toggleAllDrawersInActivePane);
      $$('.day-nav-group a.day-step').forEach(function (a) {
        var t = a.getAttribute('title') || '';
        items.push({ g: '日期', label: t, sub: a.getAttribute('href'), keys: t.toUpperCase(), run: function () { location.href = a.href; } });
      });
      $$('.session-switch a.ss-item').forEach(function (a) {
        items.push({ g: '日期', label: a.textContent.replace(/[←→]/g, '').trim(), sub: '盘前 / 盘后', keys: a.textContent.toUpperCase(), run: function () { location.href = a.href; } });
      });
      var back = $('a.btn-back');
      if (back) items.push({ g: '日期', label: '返回日历首页', sub: '', keys: '日历 HOME CALENDAR', run: function () { location.href = back.href; } });

      var seen = {};
      $$('tr.summary-row').forEach(function (tr) {
        var s = $('strong.mono', tr);
        if (!s) return;
        var sym = s.textContent.trim();
        var pane = tr.closest('.tab-pane');
        var tabId = pane ? pane.id.replace('pane-', '') : 'overview';
        var key = sym + '|' + tabId;
        if (seen[key]) return;
        seen[key] = 1;
        var blob = ((tr.getAttribute('data-search') || '') + ' ' + tr.cells[0].textContent).replace(/\s+/g, ' ').toUpperCase();
        items.push({ g: '标的', label: sym, sub: TAB_LABEL[tabId] || tabId, keys: blob, run: (function (t, id) { return function () { gotoRow(t, id); }; })(tr, tabId) });
      });
    } else if (IS_INDEX) {
      $$('.tab-btn[id^="b-m-"]').forEach(function (b) {
        items.push({ g: '月份', label: b.textContent.trim(), sub: '', keys: b.textContent.toUpperCase(), run: function () { b.click(); } });
      });
      $$('a.day-report-link').forEach(function (a) {
        var cell = a.closest('.cal-day');
        var d = cell ? ($('.day-num', cell) || {}).textContent : '';
        var lbl = (a.querySelector('.dr-title span') || a).textContent.replace(/[☀️🌙✓]/g, '').trim();
        items.push({ g: '日报', label: (cell && cell.getAttribute('data-date') || d) + ' ' + lbl, sub: '', keys: (a.getAttribute('href') + ' ' + lbl).toUpperCase(), run: function () { location.href = a.href; } });
      });
    }
    return items;
  }

  function ensurePalette() {
    if (palEl) return;
    palEl = doc.createElement('div');
    palEl.className = 'overlay';
    palEl.innerHTML =
      '<div class="palette" role="dialog" aria-modal="true" aria-label="命令面板">' +
      '<input class="palette-input" type="text" placeholder="搜索标的、页面或操作…  例如 QQQ / NVDA / 主题" autocomplete="off" spellcheck="false" />' +
      '<div class="palette-list"></div>' +
      '<div class="palette-foot"><span><span class="kbd">↑</span> <span class="kbd">↓</span> 选择</span><span><span class="kbd">Enter</span> 执行</span><span><span class="kbd">Esc</span> 关闭</span></div>' +
      '</div>';
    doc.body.appendChild(palEl);
    palInput = $('.palette-input', palEl);
    palList = $('.palette-list', palEl);
    palEl.addEventListener('mousedown', function (e) { if (e.target === palEl) closeOverlays(); });
    palInput.addEventListener('input', function () { renderPalette(palInput.value); });
    palInput.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); movePal(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); movePal(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); runPal(); }
    });
  }

  function scoreItem(it, q) {
    var L = it.label.toUpperCase();
    if (L === q) return 0;
    if (L.indexOf(q) === 0) return 1;
    if (L.indexOf(q) > -1) return 2;
    if (it.keys.indexOf(q) > -1) return 3;
    return -1;
  }

  function renderPalette(query) {
    var q = (query || '').trim().toUpperCase();
    var list = [];
    if (!q) {
      list = palIndex.filter(function (i) { return i.g !== '标的'; }).slice(0, 14);
      var firstTickers = palIndex.filter(function (i) { return i.g === '标的'; }).slice(0, 8);
      list = list.concat(firstTickers);
    } else {
      palIndex.forEach(function (it) { var s = scoreItem(it, q); if (s > -1) list.push({ it: it, s: s }); });
      list.sort(function (a, b) { return a.s - b.s; });
      list = list.slice(0, 40).map(function (x) { return x.it; });
    }
    palItems = list;
    palSel = 0;
    if (!list.length) { palList.innerHTML = '<div class="palette-empty">没有匹配项</div>'; return; }
    var html = '', lastG = null;
    list.forEach(function (it, i) {
      if (it.g !== lastG) { html += '<div class="palette-group">' + it.g + '</div>'; lastG = it.g; }
      html += '<div class="palette-item' + (i === 0 ? ' is-sel' : '') + '" data-i="' + i + '"><span class="pi-main">' + escapeHtml(it.label) + '</span><span class="pi-sub">' + escapeHtml(it.sub || '') + '</span></div>';
    });
    palList.innerHTML = html;
    $$('.palette-item', palList).forEach(function (el) {
      el.addEventListener('mousemove', function () { selPal(+el.getAttribute('data-i')); });
      el.addEventListener('click', function () { selPal(+el.getAttribute('data-i')); runPal(); });
    });
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function selPal(i) {
    palSel = i;
    $$('.palette-item', palList).forEach(function (el) { el.classList.toggle('is-sel', +el.getAttribute('data-i') === i); });
    var cur = $('.palette-item.is-sel', palList);
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }
  function movePal(d) { if (palItems.length) selPal((palSel + d + palItems.length) % palItems.length); }
  function runPal() { var it = palItems[palSel]; if (!it) return; closeOverlays(); setTimeout(it.run, 10); }

  function openPalette() {
    ensurePalette();
    closeOverlays();
    palIndex = buildPaletteIndex();
    palEl.classList.add('is-open');
    palInput.value = '';
    renderPalette('');
    setTimeout(function () { palInput.focus(); }, 0);
  }

  /* ----------------------------------------------------------------- help */
  var helpEl = null;
  function openHelp() {
    closeOverlays();
    if (!helpEl) {
      helpEl = doc.createElement('div');
      helpEl.className = 'overlay';
      readTabLabels();
      var tabHint = TABS.map(function (t) { return TAB_LABEL[t] || t; }).join(' / ');
      var rows = [
        ['⌘K / Ctrl+K 或 /', '打开命令面板（搜标的、跳页面）'],
        ['1 – ' + TABS.length, '切换 ' + (tabHint || '页面分区')],
        ['[  ]', '上一 / 下一交易日'],
        ['E', '展开 / 收起当前页全部明细'],
        ['T', '切换深色 / 浅色主题'],
        ['点击表头', '按该列排序（再次点击反向，第三次还原）'],
        ['Esc', '关闭弹层']
      ];
      if (!IS_PUBLIC) rows.splice(6, 0, ['点击命令条', '一键复制记账 / 调单命令']);
      if (IS_INDEX) rows[1] = ['← →', '切换月份'];
      helpEl.innerHTML = '<div class="help-card"><h3>键盘快捷键</h3><div class="help-grid">' +
        rows.map(function (r) { return '<span class="kbd">' + escapeHtml(r[0]) + '</span><span>' + escapeHtml(r[1]) + '</span>'; }).join('') +
        '</div></div>';
      helpEl.addEventListener('mousedown', function (e) { if (e.target === helpEl) closeOverlays(); });
      doc.body.appendChild(helpEl);
    }
    helpEl.classList.add('is-open');
  }
  function closeOverlays() {
    $$('.overlay.is-open').forEach(function (o) { o.classList.remove('is-open'); });
  }

  /* ------------------------------------------------------------ shortcuts */
  doc.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    var typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); openPalette(); return; }
    if (e.key === 'Escape') { closeOverlays(); return; }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === '/') { e.preventDefault(); openPalette(); return; }
    if (e.key === '?') { openHelp(); return; }
    if (e.key === 't' || e.key === 'T') { toggleTheme(); return; }
    if (IS_DAY_PAGE) {
      if ('123456789'.indexOf(e.key) > -1 && e.key.length === 1) {
        var tIdx = +e.key - 1;
        if (tIdx < TABS.length) { switchTab(TABS[tIdx]); return; }
      }
      if (e.key === 'e' || e.key === 'E') { toggleAllDrawersInActivePane(); return; }
      if (e.key === '[' || e.key === ']') {
        var steps = $$('.day-nav-group a.day-step');
        var a = e.key === '[' ? steps.filter(function (x) { return (x.title || '').indexOf('上一') === 0; })[0]
                              : steps.filter(function (x) { return (x.title || '').indexOf('下一') === 0; })[0];
        if (a) location.href = a.href; else toast(e.key === '[' ? '已是最早一个交易日' : '已是最新一个交易日');
      }
    }
    if (IS_INDEX && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      var mb = $$('.tab-btn[id^="b-m-"]');
      var idx = mb.map(function (b) { return b.classList.contains('active'); }).indexOf(true);
      var to = mb[idx + (e.key === 'ArrowRight' ? 1 : -1)];
      if (to) to.click();
    }
  });

  /* ------------------------------------------------- chrome interactions */
  var topbar = $('.topbar');
  var toTop = null;
  function updateToTop() {
    var y = window.scrollY || doc.documentElement.scrollTop;
    if (topbar) topbar.classList.toggle('is-scrolled', y > 6);
    if (toTop) toTop.classList.toggle('is-show', y > 600);
  }
  function initChrome() {
    toTop = doc.createElement('button');
    toTop.className = 'to-top';
    toTop.setAttribute('aria-label', '回到顶部');
    toTop.textContent = '↑';
    toTop.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
    doc.body.appendChild(toTop);
    window.addEventListener('scroll', updateToTop, { passive: true });
    updateToTop();

    $$('[data-act="theme"]').forEach(function (b) { b.addEventListener('click', toggleTheme); });
    $$('[data-act="palette"]').forEach(function (b) { b.addEventListener('click', openPalette); });
    $$('[data-act="help"]').forEach(function (b) { b.addEventListener('click', openHelp); });
    syncThemeBtn();

    // close the data-health popover when clicking elsewhere
    doc.addEventListener('click', function (e) {
      $$('.health-pop[open]').forEach(function (d) { if (!d.contains(e.target)) d.removeAttribute('open'); });
    });

    // make summary rows keyboard accessible
    $$('tr.summary-row').forEach(function (tr) {
      tr.setAttribute('tabindex', '0');
      tr.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tr.click(); }
      });
    });

    // calendar: restore month, bring today into view
    if (IS_INDEX) {
      var saved = null;
      try { saved = sessionStorage.getItem('sd-month'); } catch (e) { /* ignore */ }
      if (saved && $('#' + saved)) pickMonth(saved);
      var today = $('.cal-day.today');
      if (today && !location.hash && (window.scrollY || 0) < 5 && today.getBoundingClientRect().top > window.innerHeight * 0.6) {
        setTimeout(function () { today.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 120);
      }
    }
  }

  /* ----------------------------------------------------------------- boot */
  function initHash() {
    var h = (location.hash || '').replace('#', '');
    if (TABS.indexOf(h) !== -1) switchTab(h, { noScroll: true });
  }
  window.addEventListener('hashchange', initHash);

  // legacy inline handlers used by generated markup
  window.switchTab = switchTab;
  window.toggleRow = toggleRow;
  window.filterRot = filterRot;
  window.filterOpt = filterOpt;
  window.filterGrp = filterGrp;
  window.applyLvlFilter = applyLvlFilter;
  window.toggleAllLevels = toggleAllLevels;
  window.toggleLevelGroup = toggleLevelGroup;
  window.pickMonth = pickMonth;
  window.sdToast = toast;

  initSortable();
  initChrome();
  if (IS_DAY_PAGE) initHash();
})();
