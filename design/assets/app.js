/* ============================================================
   تفاعلات نموذج الواجهات
   جميع البيانات المعروضة هنا بيانات توضيحية للتصميم.
   ============================================================ */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  let toastTimer = null;
  let approvalMode = 'approve';
  let approvalTarget = '';

  /* ----------------------------------------------------------
     طباعة الوثائق
     ---------------------------------------------------------- */
  const PRINT_STAGE = document.getElementById('printStage');
  const printModal = document.getElementById('printModal');
  const printPreviewStage = document.getElementById('printPreviewStage');
  const printPreviewMeta = document.getElementById('printPreviewMeta');
  let printPayload = null;
  let requestSeq = 419;
  let inspectionSeq = 119;
  let maintenanceSeq = 22;
  let custodySeq = 31;

  const PRINT_REFS = {
    dashboard: 'DSH', inventory: 'INV', asset: 'AST', stocktake: 'STK',
    transfer: 'TRF', workflow: 'APV', reports: 'RPT', users: 'USR',
    maintenance: 'MNT', custody: 'CUS', labels: 'LBL', tables: 'TBL',
    audit: 'AUD', health: 'HLT', backup: 'BKP', settings: 'SET',
    putaway: 'PUT', requests: 'SRV', inspections: 'INS', cost: 'CST'
  };
  const TODAY_AR = '13 ديسمبر 2026';

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function activeViewId() {
    const active = document.querySelector('.view.active');
    return active ? active.dataset.view : 'dashboard';
  }

  function textOf(element) {
    if (!element) return '';
    return (element.innerText || element.textContent || '').trim();
  }

  function controlValue(selector) {
    const element = $(selector);
    if (!element) return '—';
    if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') {
      return element.value || element.getAttribute('value') || '';
    }
    if (element.tagName === 'SELECT' && element.options[element.selectedIndex]) {
      return textOf(element.options[element.selectedIndex]);
    }
    return textOf(element);
  }

  function findPrintTable(viewId) {
    const view = document.getElementById(`view-${viewId}`);
    if (!view) return null;
    if (viewId === 'reports') return view.querySelector('.report-sheet table');
    return view.querySelector('table.data-table') || view.querySelector('table');
  }

  function cellText(cell) {
    const input = cell.querySelector('input');
    if (input) return input.value || input.getAttribute('value') || '';
    const select = cell.querySelector('select');
    if (select && select.options[select.selectedIndex]) return textOf(select.options[select.selectedIndex]);
    const clone = cell.cloneNode(true);
    clone.querySelectorAll('div').forEach((div) => div.insertAdjacentText('afterend', ' '));
    return (clone.innerText || clone.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function extractPrintTable(table) {
    if (!table) return { headers: [], rows: [] };
    const head = table.tHead || table.querySelector('thead');
    const headers = head
      ? Array.from(head.querySelectorAll('th'))
        .filter((th) => !th.classList.contains('col-check') && !th.querySelector('.sr-only'))
        .map((th) => textOf(th)).filter(Boolean)
      : [];
    const body = table.tBodies[0] || table.querySelector('tbody');
    const rows = body
      ? Array.from(body.querySelectorAll('tr')).map((row) => Array.from(row.querySelectorAll('td'))
        .filter((cell) => !cell.classList.contains('col-check')).map(cellText))
      : [];
    if (headers.length) {
      const keep = headers.map((_, index) => rows.some((row) => (row[index] || '').trim() !== ''));
      if (keep.some(Boolean)) {
        return {
          headers: headers.filter((_, index) => keep[index]),
          rows: rows.map((row) => row.filter((_, index) => keep[index]))
        };
      }
    }
    return { headers: [], rows: [] };
  }

  function buildPrintSheet(payload) {
    const metaHtml = (payload.meta || []).map(([label, value]) => (
      `<span>${escapeHtml(label)}: <strong>${escapeHtml(value)}</strong></span>`
    )).join('');
    const headers = payload.headers || [];
    const rows = payload.rows || [];
    const tableHtml = headers.length && rows.length
      ? `<table class="print-table"><thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
      : '<p class="print-empty">لا توجد سجلات لطباعة هذه الواجهة.</p>';
    const signatureHtml = payload.signature
      ? `<div class="print-sign"><div>أعده: ${escapeHtml(payload.preparedBy || 'سارة حسن')}</div><div>اعتمد: ______________________</div></div>`
      : '';
    return `<div class="print-doc">
      <div class="print-head">
        <div class="print-brand">
          <div class="brand-mark"><svg class="icon" aria-hidden="true"><use href="#i-box"></use></svg></div>
          <div><strong>نظام إدارة المخازن والأصول</strong><span>نسخة محلية · مستند إداري</span></div>
        </div>
        <div class="print-ref">مرجع: <strong>${escapeHtml(payload.ref)}</strong><br>تاريخ الإصدار: ${TODAY_AR}</div>
      </div>
      <h1>${escapeHtml(payload.title)}</h1>
      <p class="print-subtitle">${escapeHtml(payload.subtitle || '')}</p>
      <div class="print-meta">${metaHtml}</div>
      ${tableHtml}
      <div class="print-summary"><span>إجمالي السجلات: ${rows.length}</span><span>${escapeHtml(payload.summaryNote || 'المستودع الرئيسي')}</span></div>
      ${signatureHtml}
      <div class="print-foot"><span>نظام إدارة المخازن والأصول — وثيقة محلية</span><span>${escapeHtml(payload.ref)}</span></div>
    </div>`;
  }

  function printPayloadForView(viewId) {
    const view = document.getElementById(`view-${viewId}`);
    if (!view) return null;
    let title = view.dataset.title || viewId;
    let subtitle = textOf(view.querySelector('.page-subtitle'));
    let headers = [];
    let rows = [];
    let signature = false;
    let summaryNote = '';

    if (viewId === 'dashboard') {
      const cards = Array.from(view.querySelectorAll('.kpi-card'));
      rows = cards.map((card) => [
        textOf(card.querySelector('.kpi-label')),
        textOf(card.querySelector('.kpi-value')),
        textOf(card.querySelector('.kpi-meta')) || '—'
      ]);
      headers = ['المؤشر', 'القيمة', 'التفاصيل'];
      subtitle = textOf(view.querySelector('.dashboard-date')) || 'ملخص التشغيل';
    } else if (viewId === 'asset') {
      title = textOf(view.querySelector('.page-title')) || title;
      subtitle = textOf(view.querySelector('.page-subtitle')) || subtitle;
      rows = [];
      view.querySelectorAll('.asset-summary .info-table tr').forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll('td')).map(cellText);
        if (cells.length === 2) rows.push(cells);
      });
      view.querySelectorAll('.custody-box .row').forEach((row) => {
        const cells = Array.from(row.children).map(textOf);
        if (cells.length === 2) rows.push(cells);
      });
      headers = ['الحقل', 'القيمة'];
    } else if (viewId === 'workflow') {
      title = textOf(view.querySelector('.page-title')) || title;
      rows = Array.from(view.querySelectorAll('.approval-item')).map((item) => [
        item.dataset.type || '',
        item.dataset.requester || '',
        item.dataset.amount || '',
        item.dataset.priority || '',
        item.dataset.approval || ''
      ]);
      headers = ['النوع', 'المقدّم', 'الكمية / القيمة', 'الأولوية', 'المرجع'];
    } else if (viewId === 'settings') {
      title = 'إعدادات النظام';
      subtitle = 'نسخة من الإعدادات الحالية';
      rows = [
        ['اسم النظام', controlValue('#systemName')],
        ['الاسم المختصر', controlValue('#systemShort')],
        ['عنصر الشعار النصي', controlValue('#logoText')],
        ['لغة الواجهة', controlValue('#defaultLanguage')],
        ['الوضع الافتراضي', controlValue('#themeMode')],
        ['كثافة الواجهة', controlValue('#density')],
        ['أرقام بعد الفاصلة', controlValue('#decimalPlaces')],
        ['قواعد التقريب', controlValue('#roundingMode')],
        ['السماح بالرصيد السالب', $('#allowNegative')?.checked ? 'مسموح مع تنبيه' : 'ممنوع'],
        ['عتبة إعادة الطلب', controlValue('#reorderPoint')],
        ['تنبيه المخزون المنخفض عند', controlValue('#lowStockAlert')],
        ['تنبيه التأخر عن الموعد بـ', controlValue('#overdueDays')],
        ['حد الموافقة التلقائية', controlValue('#approvalLimit')],
        ['حجم التسمية الافتراضي', controlValue('#labelPaper')],
        ['حجم نص الواجهة', controlValue('#textScale')]
      ];
      headers = ['الإعداد', 'القيمة'];
    } else {
      const table = findPrintTable(viewId);
      if (table) {
        const extracted = extractPrintTable(table);
        headers = extracted.headers;
        rows = extracted.rows;
        const footer = table.querySelector('tfoot');
        if (footer) {
          const footerCells = Array.from(footer.querySelectorAll('td')).map(cellText).filter(Boolean);
          if (footerCells.length) summaryNote = footerCells.join(' · ');
        }
      }
      if (viewId === 'reports') {
        title = textOf(view.querySelector('.report-sheet h2')) || title;
        subtitle = textOf(view.querySelector('.report-meta')) || subtitle;
        signature = true;
      }
      if (viewId === 'inspections') signature = true;
    }

    return {
      title,
      subtitle,
      ref: `PRT-${PRINT_REFS[viewId] || 'GEN'}-${String(rows.length).padStart(3, '0')}`,
      meta: [
        ['المستودع', 'المستودع الرئيسي'],
        ['تاريخ الإصدار', TODAY_AR],
        ['المستخدم', 'أحمد المنصوري'],
        ['عدد السجلات', String(rows.length)]
      ],
      headers,
      rows,
      signature,
      summaryNote,
      preparedBy: 'سارة حسن'
    };
  }

  $('#printOrientation')?.addEventListener('change', applyPrintOptions);
  $('#printMargin')?.addEventListener('change', applyPrintOptions);

  function openPrintPreview(viewId, options = {}) {
    const payload = options.payload || printPayloadForView(viewId);
    if (!payload) return;
    printPayload = payload;
    printPreviewStage.innerHTML = buildPrintSheet(payload);
    if (printPreviewMeta) printPreviewMeta.textContent = `${payload.rows.length} سجل · A4 · عمودي`;
    printModal?.classList.add('open');
    printModal?.setAttribute('aria-hidden', 'false');
    window.setTimeout(() => { printPreviewStage.scrollTop = 0; }, 60);
  }

  const PRINT_OPTIONS_KEY = 'wms-print-options-v1';

  function applyPrintOptions() {
    const orientation = $('#printOrientation')?.value || 'portrait';
    const margin = $('#printMargin')?.value || 'normal';
    const margins = { normal: '12mm 10mm', tight: '8mm 8mm', wide: '16mm 14mm' };
    let styleElement = document.getElementById('printOptionsStyle');
    if (!styleElement) {
      styleElement = document.createElement('style');
      styleElement.id = 'printOptionsStyle';
      document.head.appendChild(styleElement);
    }
    styleElement.textContent = `@page { size: A4 ${orientation === 'landscape' ? 'landscape' : 'portrait'}; margin: ${margins[margin] || margins.normal}; }`;
    const label = $('.print-preview-toolbar > span');
    if (label) label.innerHTML = `<strong>A4</strong> · ${orientation === 'landscape' ? 'أفقية' : 'عمودي'} · هوامش ${margin === 'normal' ? 'عادية' : margin === 'tight' ? 'ضيقة' : 'واسعة'}`;
    try {
      localStorage.setItem(PRINT_OPTIONS_KEY, JSON.stringify({ orientation, margin }));
    } catch (error) { /* ignore */ }
  }

  function confirmPrint() {
    if (!printPayload) return;
    PRINT_STAGE.innerHTML = printPreviewStage.innerHTML;
    window.print();
    closeModal('printModal');
  }

  window.addEventListener('afterprint', () => {
    PRINT_STAGE.innerHTML = '';
  });

  window.addEventListener('beforeprint', () => {
    if (PRINT_STAGE.innerHTML) return;
    if (printModal?.classList.contains('open')) {
      PRINT_STAGE.innerHTML = printPreviewStage.innerHTML;
      return;
    }
    const payload = printPayloadForView(activeViewId());
    if (payload) PRINT_STAGE.innerHTML = buildPrintSheet(payload);
  });

  function csvCell(value) {
    return `"${String(value == null ? '' : value).replace(/"/g, '""')}"`;
  }

  function tableToCsv(table) {
    if (!table) return '';
    const headers = Array.from(table.querySelectorAll('thead th')).map((th) => th.textContent.trim()).filter(Boolean);
    const rows = Array.from(table.querySelectorAll('tbody tr')).map((row) => (
      Array.from(row.children).filter((cell) => !cell.querySelector('.row-actions') && !cell.classList.contains('col-check')).map((cell) => (cell.innerText || cell.textContent || '').trim())
    ));
    return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
  }

  function downloadCsv(filename, csv) {
    if (!window.URL || !URL.createObjectURL) return false;
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function labelSheetHead(title, subtitle) {
    return `<div class="print-head">
      <div class="print-brand">
        <div class="brand-mark"><svg class="icon" aria-hidden="true"><use href="#i-box"></use></svg></div>
        <div><strong>نظام إدارة المخازن والأصول</strong><span>طباعة تسميات · نسخة محلية</span></div>
      </div>
      <div class="print-ref">مرجع: <strong>LBL-2026-1213</strong><br>تاريخ الإصدار: ${TODAY_AR}</div>
    </div>
    <h1>${escapeHtml(title)}</h1>
    <p class="print-subtitle">${escapeHtml(subtitle)}</p>`;
  }

  function buildLabelBatchSheet() {
    const count = Math.min(200, Math.max(1, parseInt($('#batchCount')?.value, 10) || 12));
    const type = $('#batchType')?.value || 'أصول فردية';
    const labels = Array.from({ length: count }, (_, index) => (
      `<div class="label-preview">
        <div class="label-top"><strong>${escapeHtml(type)}</strong><span class="badge badge-teal">${String(index + 1).padStart(2, '0')}</span></div>
        <div class="barcode" aria-hidden="true"></div>
        <div class="label-code">نظام إدارة المخازن والأصول · دفعة ${TODAY_AR}</div>
      </div>`
    )).join('');
    return `<div class="print-doc">${labelSheetHead('دفعة تسميات', 'طباعة مجمّعة')}
      <div class="label-batch-grid">${labels}</div>
      <div class="print-foot"><span>نظام إدارة المخازن والأصول — وثيقة محلية</span><span>LBL-2026-1213</span></div>
    </div>`;
  }

  function printSingleLabel() {
    const preview = document.querySelector('#view-labels .label-preview');
    if (!preview) return;
    PRINT_STAGE.innerHTML = `<div class="print-doc">${labelSheetHead('تسمية أصل', 'تسمية مفردة')}${preview.outerHTML}
      <div class="print-foot"><span>نظام إدارة المخازن والأصول — وثيقة محلية</span><span>LBL-2026-1213</span></div>
    </div>`;
    window.print();
  }

  function printLabelByCode(code) {
    PRINT_STAGE.innerHTML = `<div class="print-doc">${labelSheetHead('إعادة طباعة تسمية', 'تسمية مفردة')}
      <div class="label-preview">
        <div class="label-top"><strong>إعادة طباعة</strong><span class="badge badge-teal">${escapeHtml(code)}</span></div>
        <div class="barcode" aria-hidden="true"></div>
        <div class="label-code">${escapeHtml(code)} · استرجاع من سجل الطباعة</div>
      </div>
      <div class="print-foot"><span>نظام إدارة المخازن والأصول — وثيقة محلية</span><span>${escapeHtml(code)}</span></div>
    </div>`;
    window.print();
  }

  function openLabelBatchPreview() {
    printPayload = { custom: true };
    printPreviewStage.innerHTML = buildLabelBatchSheet();
    if (printPreviewMeta) printPreviewMeta.textContent = 'دفعة تسميات · A4 · معاينة';
    printModal?.classList.add('open');
    printModal?.setAttribute('aria-hidden', 'false');
    window.setTimeout(() => { printPreviewStage.scrollTop = 0; }, 60);
  }

  function printLabelBatch() {
    PRINT_STAGE.innerHTML = buildLabelBatchSheet();
    window.print();
    closeModal('labelBatchModal');
  }

  /* ----------------------------------------------------------
     إشعارات داخلية
     ---------------------------------------------------------- */
  let busy = false;
  let modalDirty = false;

  function setBusy(on, message) {
    busy = on;
    const overlay = $('#busyOverlay');
    const label = $('#busyText');
    if (overlay) overlay.hidden = !on;
    if (label && message) label.textContent = message;
    document.body.classList.toggle('is-busy', on);
  }

  function invalidField(element, message) {
    if (!element) { showToast(message); return; }
    element.classList.add('invalid');
    element.focus();
    showToast(message);
  }

  function showToast(message) {
    const toast = $('#toast');
    const text = $('#toastText');
    if (!toast || !text) return;
    text.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 3400);
  }

  function setModal(id, isOpen) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.toggle('open', isOpen);
    modal.setAttribute('aria-hidden', String(!isOpen));
    if (isOpen) {
      const focusable = modal.querySelector('input, select, textarea, button');
      window.setTimeout(() => focusable?.focus(), 60);
    }
  }

  function openModal(id) {
    modalDirty = false;
    setModal(id, true);
  }

  function closeModal(id) {
    modalDirty = false;
    setModal(id, false);
  }

  /* ----------------------------------------------------------
     التنقل بين الشاشات
     ---------------------------------------------------------- */
  function navigate(viewId) {
    if (!viewId) return;
    const target = document.getElementById(`view-${viewId}`);
    if (!target) return;

    $$('.view').forEach((view) => {
      view.classList.toggle('active', view === target);
    });

    $$('.nav-item').forEach((item) => {
      const isActive = item.dataset.nav === viewId;
      item.classList.toggle('active', isActive);
      if (isActive) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });

    const title = target.dataset.title || viewId;
    const crumb = $('#crumbTitle');
    if (crumb) crumb.textContent = title;

    $('#sidebar')?.classList.remove('mobile-open');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  $$('[data-nav]').forEach((element) => {
    element.addEventListener('click', (event) => {
      event.preventDefault();
      if (modalDirty && $$('.modal-overlay.open').length) {
        showToast('احفظ أو ألغِ التحديثات داخل النافذة المفتوحة قبل التنقل.');
        return;
      }
      navigate(element.dataset.nav);
    });
  });

  $$('a[href^="#view-"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      navigate(link.getAttribute('href').replace('#view-', ''));
    });
  });

  const sidebar = $('#sidebar');
  const sidebarToggle = $('#sidebarToggle');
  if (sidebarToggle && sidebar) {
    sidebarToggle.addEventListener('click', () => {
      const isOpen = sidebar.classList.toggle('mobile-open');
      sidebarToggle.setAttribute('aria-expanded', String(isOpen));
    });
  }

  /* ----------------------------------------------------------
     الوضع الليلي
     ---------------------------------------------------------- */
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const toggle = $('#themeToggle');
    if (toggle) {
      toggle.setAttribute('aria-label', theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'تبديل الوضع الليلي');
    }
    try { localStorage.setItem('warehouse-theme', theme); } catch (_) { /* ignore */ }
  }

  const themeToggle = $('#themeToggle');
  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });
  }
  try {
    const savedTheme = localStorage.getItem('warehouse-theme');
    if (savedTheme === 'dark' || savedTheme === 'light') applyTheme(savedTheme);
  } catch (_) { /* ignore */ }

  /* ----------------------------------------------------------
     قائمة الإشعارات وقائمة المستخدم
     ---------------------------------------------------------- */
  const notificationsBtn = $('#notificationsBtn');
  const notificationsPanel = $('#notificationsPanel');
  const notificationsWrap = $('.notifications-wrap');
  const userMenu = $('#userMenu');

  function closeNotifications() {
    notificationsWrap?.classList.remove('open');
    notificationsBtn?.setAttribute('aria-expanded', 'false');
    notificationsPanel?.setAttribute('aria-hidden', 'true');
  }

  function closeUserMenu() {
    userMenu?.classList.remove('open');
    userMenu?.querySelector('.user-avatar')?.setAttribute('aria-expanded', 'false');
    userMenu?.querySelector('.user-panel')?.setAttribute('aria-hidden', 'true');
  }

  notificationsBtn?.addEventListener('click', (event) => {
    event.stopPropagation();
    const isOpen = notificationsWrap.classList.toggle('open');
    notificationsBtn.setAttribute('aria-expanded', String(isOpen));
    notificationsPanel.setAttribute('aria-hidden', String(!isOpen));
    if (isOpen) closeUserMenu();
  });

  userMenu?.querySelector('.user-avatar')?.addEventListener('click', (event) => {
    event.stopPropagation();
    const isOpen = userMenu.classList.toggle('open');
    userMenu.querySelector('.user-avatar').setAttribute('aria-expanded', String(isOpen));
    userMenu.querySelector('.user-panel').setAttribute('aria-hidden', String(!isOpen));
    if (isOpen) closeNotifications();
  });

  $$('.user-panel button').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.dataset.action;
      closeUserMenu();
      if (action === 'logout') showToast('تم تسجيل الخروج. هذا مثال لتفاعل القائمة.');
      else if (action === 'profile') showToast('ملف المستخدم يمكن تعديله من صفحة الإعدادات.');
      else showToast('افتح الإعدادات من القائمة الجانبية.');
    });
  });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('.notifications-wrap')) closeNotifications();
    if (!event.target.closest('.user-menu')) closeUserMenu();
  });

  /* ----------------------------------------------------------
     البحث العام
     ---------------------------------------------------------- */
  const searchOverlay = $('#searchOverlay');
  const openSearchBtn = $('#openSearch');
  const globalSearchInput = $('#globalSearchInput');
  const searchResults = $('#searchResults');
  const searchEmpty = $('#searchEmpty');

  function openSearch() {
    if (!searchOverlay || !globalSearchInput) return;
    searchOverlay.classList.add('open');
    searchOverlay.setAttribute('aria-hidden', 'false');
    window.setTimeout(() => globalSearchInput.focus(), 60);
  }

  function closeSearch() {
    if (!searchOverlay) return;
    searchOverlay.classList.remove('open');
    searchOverlay.setAttribute('aria-hidden', 'true');
    openSearchBtn?.focus();
  }

  openSearchBtn?.addEventListener('click', openSearch);
  searchOverlay?.addEventListener('click', (event) => {
    if (event.target === searchOverlay) closeSearch();
  });

  function filterSearchResults() {
    if (!globalSearchInput || !searchResults) return;
    const query = globalSearchInput.value.trim().toLowerCase();
    let visibleCount = 0;

    $$('.search-group', searchResults).forEach((group) => {
      let groupHasMatch = false;
      $$('.search-result', group).forEach((result) => {
        const haystack = (result.dataset.search || '').toLowerCase();
        const matches = !query || haystack.includes(query);
        result.hidden = !matches;
        if (matches) {
          groupHasMatch = true;
          visibleCount += 1;
        }
      });
      group.hidden = !groupHasMatch;
    });

    if (searchEmpty) searchEmpty.hidden = visibleCount !== 0;
  }

  globalSearchInput?.addEventListener('input', filterSearchResults);

  $$('.search-result').forEach((result) => {
    result.addEventListener('click', () => {
      closeSearch();
      const target = result.dataset.target;
      if (target) navigate(target);
    });
    result.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        result.click();
      }
    });
  });

  /* ----------------------------------------------------------
     درج تفاصيل الصنف
     ---------------------------------------------------------- */
  const itemDrawer = $('#itemDrawer');
  const drawerOverlay = $('#drawerOverlay');
  const drawerClose = $('#drawerClose');

  function openDrawer(row) {
    if (!itemDrawer || !row) return;
    const data = row.dataset;

    $('#drawerCode').textContent = data.code || '—';
    $('#drawerName').textContent = data.name || '—';
    $('#drawerLocation').textContent = data.location || '—';
    $('#drawerCategory').textContent = data.category || '—';
    $('#drawerUnit').textContent = data.unit || '—';
    $('#drawerStock').textContent = data.stock || '—';
    $('#drawerAvailable').textContent = data.available || '—';

    const statusMap = {
      'متاح': ['badge-green', '<span class="dot"></span>متاح'],
      'منخفض': ['badge-amber', '<span class="dot"></span>منخفض'],
      'محجوز': ['badge-blue', '<span class="dot"></span>محجوز'],
      'محجوزة': ['badge-blue', '<span class="dot"></span>محجوزة'],
      'قيد الصيانة': ['badge-purple', '<span class="dot"></span>قيد الصيانة'],
      'معطل': ['badge-red', '<span class="dot"></span>معطل']
    };
    const status = statusMap[data.status] || ['badge-neutral', '<span class="dot"></span>' + (data.status || '—')];
    const statusEl = $('#drawerStatus');
    statusEl.className = `badge ${status[0]}`;
    statusEl.innerHTML = status[1];

    itemDrawer.classList.add('open');
    itemDrawer.setAttribute('aria-hidden', 'false');
    drawerOverlay?.classList.add('open');
  }

  function closeDrawer() {
    itemDrawer?.classList.remove('open');
    itemDrawer?.setAttribute('aria-hidden', 'true');
    drawerOverlay?.classList.remove('open');
  }

  $$('tr[data-item]').forEach((row) => {
    row.addEventListener('click', () => openDrawer(row));
  });

  drawerClose?.addEventListener('click', closeDrawer);
  drawerOverlay?.addEventListener('click', closeDrawer);

  $$('.drawer-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      $$('.drawer-tab').forEach((item) => {
        item.classList.toggle('active', item === tab);
        item.setAttribute('aria-selected', String(item === tab));
      });
      $$('.drawer-panel').forEach((panel) => {
        panel.classList.toggle('active', panel.dataset.drawerPanel === tab.dataset.drawerTab);
      });
    });
  });

  /* ----------------------------------------------------------
     أقسام تفاصيل الأصل
     ---------------------------------------------------------- */
  $$('.asset-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      $$('.asset-tab').forEach((item) => {
        item.classList.toggle('active', item === tab);
        item.setAttribute('aria-selected', String(item === tab));
      });
      $$('.asset-panel').forEach((panel) => {
        panel.classList.toggle('active', panel.dataset.assetPanel === tab.dataset.assetTab);
      });
    });
  });

  /* ----------------------------------------------------------
     إدخال أعداد الجرد
     ---------------------------------------------------------- */
  const stocktakeTable = document.getElementById('stocktakeTable');

  function recalcStocktakeRow(row) {
    const expected = Number(row.dataset.expected || 0);
    const input = row.querySelector('.count-input');
    const counted = Number(input?.value || 0);
    const difference = counted - expected;
    const varianceCell = row.querySelector('.variance');
    const statusCell = row.querySelector('[data-status]');
    if (!varianceCell || !statusCell) return;

    const badgeClass = difference === 0 ? 'badge-green' : difference < 0 ? 'badge-red' : 'badge-blue';
    varianceCell.innerHTML = `<span class="badge ${badgeClass}"><span class="dot"></span>${difference > 0 ? '+' : ''}${difference}</span>`;
    if (difference === 0) {
      statusCell.innerHTML = '<span class="badge badge-green"><span class="dot"></span>مطابق</span>';
    } else if (expected === 0) {
      statusCell.innerHTML = '<span class="badge badge-red"><span class="dot"></span>غير متوقع</span>';
    } else {
      statusCell.innerHTML = '<span class="badge badge-amber"><span class="dot"></span>يحتاج مراجعة</span>';
    }
    row.classList.toggle('is-selected', difference !== 0);
    if (difference === 0) row.style.background = '';
    else if (expected === 0) row.style.background = 'var(--red-bg)';
    else row.style.background = '';

    const unexpected = document.getElementById('statUnexpected');
    if (unexpected) {
      const count = $$('#stocktakeTable tr').filter((tr) => (
        Number(tr.dataset.expected) === 0 && Number(tr.querySelector('.count-input')?.value || 0) > 0
      )).length;
      unexpected.textContent = String(count);
    }
  }

  if (stocktakeTable) {
    stocktakeTable.addEventListener('input', (event) => {
      const input = event.target.closest('.count-input');
      if (!input) return;
      input.classList.remove('invalid');
      const row = input.closest('tr');
      if (row) recalcStocktakeRow(row);
    });
    stocktakeTable.addEventListener('change', (event) => {
      const input = event.target.closest('.count-input');
      if (!input) return;
      if (input.value === '' || Number(input.value) < 0) {
        input.classList.add('invalid');
        return;
      }
      recalcStocktakeRow(input.closest('tr'));
    });
  }

  /* ----------------------------------------------------------
     نافذة إنشاء صنف
     ---------------------------------------------------------- */
  const itemModal = $('#itemModal');
  const itemModalClose = $('#itemModalClose');
  const itemModalCancel = $('#itemModalCancel');

  function openItemModal() {
    itemModal?.classList.add('open');
    itemModal?.setAttribute('aria-hidden', 'false');
    window.setTimeout(() => $('#newItemName')?.focus(), 60);
  }

  function closeItemModal() {
    itemModal?.classList.remove('open');
    itemModal?.setAttribute('aria-hidden', 'true');
  }

  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="new-item"]')) openItemModal();
  });

  itemModalClose?.addEventListener('click', closeItemModal);
  itemModalCancel?.addEventListener('click', closeItemModal);
  itemModal?.addEventListener('click', (event) => {
    if (event.target === itemModal) closeItemModal();
  });
  $('#itemModalSave')?.addEventListener('click', () => {
    const name = $('#newItemName')?.value.trim();
    if (!name) {
      invalidField($('#newItemName'), 'اسم الصنف مطلوب قبل الحفظ.');
      return;
    }
    const table = $('#inventoryTable');
    if (!table) return;
    const category = $('#newItemCategory')?.value || 'مستلزمات';
    const unit = $('#newItemUnit')?.value || 'وحدة';
    let code = $('#newItemCode')?.value.trim();
    if (!code) {
      const family = { تبريد: '2400', معدات: '1200', عبوات: '2400', مستلزمات: '080' }[category] || '000';
      const used = new Set(Array.from(table.querySelectorAll('tbody tr')).map((row) => row.dataset.code));
      let sequence = 1;
      do { code = `IC-${family}-${String(sequence).padStart(3, '0')}`; sequence += 1; } while (used.has(code));
    }
    const row = document.createElement('tr');
    row.dataset.code = code;
    row.dataset.name = name;
    row.dataset.category = category;
    row.dataset.unit = unit;
    row.dataset.stock = '0';
    row.dataset.available = '0';
    row.dataset.reserved = '0';
    row.dataset.location = 'غير محدد';
    row.dataset.status = 'جديد';
    row.dataset.verified = 'غير';
    row.innerHTML = `<td class="strong">${escapeHtml(code)}</td><td><div class="item-title">${escapeHtml(name)}</div><div class="item-code">صنف جديد</div></td><td>${escapeHtml(category)}</td><td>${escapeHtml(unit)}</td><td class="num strong">0</td><td class="num">0</td><td class="num">0</td><td><span class="muted">غير محدد</span></td><td><span class="badge badge-neutral"><span class="dot"></span>جديد</span></td><td class="muted">الآن</td><td><div class="row-actions"><button class="row-action" aria-label="تفاصيل"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-eye"></use></svg></button><button class="row-action" aria-label="إجراء"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-more"></use></svg></button></div></td>`;
    table.tBodies[0].insertBefore(row, table.tBodies[0].firstChild);
    const countBadge = $('#inventoryCount');
    if (countBadge) countBadge.textContent = String((parseInt(String(countBadge.textContent).replace(/,/g, ''), 10) || 0) + 1).replace(/\B(?=(\d{3})+(?=\D))/g, ',');
    showToast(`تم إنشاء الصنف ${code} بنجاح.`);
    closeItemModal();
  });

  /* ----------------------------------------------------------
     نافذة تأكيد الموافقة
     ---------------------------------------------------------- */
  const approvalModal = $('#approvalModal');
  const approvalModalClose = $('#approvalModalClose');
  const approvalCancel = $('#approvalCancel');
  const approvalConfirm = $('#approvalConfirm');
  const approvalComment = $('#approvalComment');

  function openApprovalModal(mode, target) {
    approvalMode = mode;
    approvalTarget = target || '';
    $('#approvalModalTitle').textContent = mode === 'approve' ? 'تأكيد الموافقة' : 'تأكيد الرفض';
    $('#approvalModalSubtitle').textContent = approvalTarget
      ? `سيُسجَّل قرارك على الطلب ${approvalTarget}.`
      : 'سيُسجَّل قرارك في سجل التدقيق.';
    approvalConfirm.textContent = mode === 'approve' ? 'تأكيد الموافقة' : 'تأكيد الرفض';
    approvalConfirm.className = `btn ${mode === 'approve' ? 'btn-primary' : 'btn-danger'}`;
    if (approvalComment) approvalComment.value = '';
    approvalModal?.classList.add('open');
    approvalModal?.setAttribute('aria-hidden', 'false');
    window.setTimeout(() => approvalComment?.focus(), 60);
  }

  function closeApprovalModal() {
    approvalModal?.classList.remove('open');
    approvalModal?.setAttribute('aria-hidden', 'true');
  }

  function requestApproval(mode, target) {
    openApprovalModal(mode, target);
  }

  approvalModalClose?.addEventListener('click', closeApprovalModal);
  approvalCancel?.addEventListener('click', closeApprovalModal);
  approvalModal?.addEventListener('click', (event) => {
    if (event.target === approvalModal) closeApprovalModal();
  });
  approvalConfirm?.addEventListener('click', () => {
    if (approvalMode === 'approve') {
      showToast(`تمت الموافقة على ${approvalTarget || 'الطلب'}.`);
    } else {
      showToast(`تم رفض ${approvalTarget || 'الطلب'} مع تسجيل سببه.`);
    }
    closeApprovalModal();
  });

  /* ----------------------------------------------------------
     قائمة الموافقات
     ---------------------------------------------------------- */
  $$('.approval-item').forEach((item) => {
    item.addEventListener('keydown', (event) => {
      if (event.target !== item) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        item.click();
      }
    });

    item.addEventListener('click', () => {
      $$('.approval-item').forEach((other) => other.classList.toggle('active', other === item));
      const type = item.dataset.type || '—';
      const requester = item.dataset.requester || '—';
      const amount = item.dataset.amount || '—';
      const priority = item.dataset.priority || '—';
      const ref = item.dataset.approval || '—';
      $('#detailType').textContent = type;
      $('#detailRequester').textContent = requester;
      $('#detailAmount').textContent = amount;
      $('#detailPriority').textContent = priority;
      $('#detailRef').textContent = ref;
    });

    $$('[data-action="approve"], [data-action="reject"]', item).forEach((button) => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        requestApproval(button.dataset.action, item.dataset.approval);
      });
    });
  });

  $$('[data-action="approve"], [data-action="reject"]').forEach((button) => {
    if (button.closest('.approval-item')) return;
    button.addEventListener('click', () => {
      const active = $('.approval-item.active');
      requestApproval(button.dataset.action, active?.dataset.approval);
    });
  });

  /* ----------------------------------------------------------
     إدراج السجلات الجديدة في الجداول
     ---------------------------------------------------------- */
  function insertTableRow(tableId, cells) {
    const table = document.getElementById(tableId);
    const body = table?.tBodies[0];
    if (!body) return false;
    const row = document.createElement('tr');
    cells.forEach((html) => {
      const cell = document.createElement('td');
      cell.innerHTML = html;
      row.appendChild(cell);
    });
    body.insertBefore(row, body.firstChild);
    return true;
  }

  function formatDateInput(value) {
    if (!value) return '—';
    const parts = value.split('-').map(Number);
    if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) return value;
    const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return `${parts[2]} ${months[parts[1] - 1] || ''} ${parts[0]}`;
  }

  function addRequestRow() {
    const service = $('#requestService')?.value || 'خدمة عامة';
    const employee = $('#requestEmployee')?.value?.trim() || 'غير محدد';
    const target = $('#requestTarget')?.value?.trim() || '—';
    const description = $('#requestDescription')?.value?.trim() || '—';
    const priority = $('#requestPriority')?.value || 'عادية';
    const priorityClass = priority === 'عالية' ? 'badge-red' : priority === 'منخفضة' ? 'badge-blue' : 'badge-amber';
    requestSeq += 1;
    const ref = `SRV-2026-${String(requestSeq).padStart(5, '0')}`;
    return insertTableRow('requestsTable', [
      `<div class="item-title">${ref}</div><div class="item-code">طلب جديد</div>`,
      `<div class="item-title">${escapeHtml(employee)}</div><div class="item-code">${escapeHtml(target)}</div>`,
      escapeHtml(service),
      escapeHtml(description),
      `<span class="badge ${priorityClass}">${escapeHtml(priority)}</span>`,
      '<span class="muted">اليوم</span>',
      '<span class="muted">—</span>',
      '<span class="badge badge-amber"><span class="dot"></span>مفتوح</span>'
    ]);
  }

  function addInspectionRow() {
    const type = $('#inspectionType')?.value || 'دورية';
    const asset = $('#inspectionAsset')?.value?.trim() || '—';
    const inspector = $('#inspectionInspector')?.value?.trim() || '—';
    const result = $('#inspectionResult')?.value || 'ناجح';
    const date = formatDateInput($('#inspectionDate')?.value);
    const checkboxes = $$('#inspectionModal input[type="checkbox"]');
    const checked = checkboxes.filter((box) => box.checked).length;
    const total = checkboxes.length;
    const resultClass = result === 'غير ناجح' ? 'badge-red' : result === 'مشروط' ? 'badge-amber' : 'badge-green';
    inspectionSeq += 1;
    const ref = `INS-2026-${String(inspectionSeq).padStart(4, '0')}`;
    return insertTableRow('inspectionsTable', [
      `<div class="item-title">${ref}</div><div class="item-code">فحص مسجّل</div>`,
      `<div class="item-title">${escapeHtml(asset)}</div><div class="item-code">${escapeHtml(type)}</div>`,
      escapeHtml(type),
      `<span class="muted">${escapeHtml(date)}</span>`,
      escapeHtml(inspector),
      `${checked} من ${total} بنود`,
      `<span class="badge ${resultClass}"><span class="dot"></span>${escapeHtml(result)}</span>`
    ]);
  }

  function addPutawayRow() {
    const box = $('#putawayBox')?.value?.trim() || 'SHP-غير محدد';
    const item = $('#putawayItem')?.value?.trim() || '—';
    const quantity = $('#putawayQty')?.value || '1';
    const rack = $('#putawayRack')?.value || 'الرصيف A';
    const zone = $('#putawayZone')?.value || '—';
    return insertTableRow('putawayTable', [
      `<div class="item-title">${escapeHtml(box)}</div><div class="item-code">مهمة جديدة</div>`,
      escapeHtml(item),
      `<span class="num">${escapeHtml(quantity)}</span>`,
      `<span class="muted">${escapeHtml(rack)}</span>`,
      escapeHtml(zone),
      '<span class="badge badge-amber"><span class="dot"></span>قيد التخزين</span>',
      '<div class="row-actions"><button class="row-action" data-action="confirm-putaway" aria-label="تأكيد التخزين"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-check"></use></svg></button></div>'
    ]);
  }

  function appendTableFieldRow(type) {
    const container = $('#tableFields');
    if (!container) return;
    const row = document.createElement('div');
    row.className = 'form-row';
    row.innerHTML = `<input class="input" placeholder="اسم الحقل" style="flex:1;">
      <select class="select" aria-label="نوع الحقل">${['نص', 'رقم', 'تاريخ', 'اختيار'].map((option) => `<option${option === type ? ' selected' : ''}>${option}</option>`).join('')}</select>
      <label class="checkbox"><input type="checkbox"> مطلوب</label>
      <button class="row-action" data-action="remove-table-field" aria-label="إزالة"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-close"></use></svg></button>`;
    container.appendChild(row);
  }

  function refreshUsersSummary() {
    const rows = $$('#usersTable tbody tr');
    const active = rows.filter((row) => (row.dataset.userStatus || '') !== 'معطل').length;
    const summary = $('#usersSummary');
    if (summary) summary.textContent = `${rows.length} حسابات · ${active} نشطة`;
  }

  let documentsSeq = 3;

  function refreshDocumentsKpis() {
    const rows = $$('#documentsTable tbody tr');
    const today = rows.filter((row) => (row.dataset.docDate || '').includes('اليوم')).length;
    const pending = rows.filter((row) => (row.textContent || '').includes('قيد التسجيل') || (row.textContent || '').includes('قيد الموافقة') || (row.textContent || '').includes('قيد التنفيذ')).length;
    const setText = (id, value) => { const el = $(id); if (el) el.textContent = String(value); };
    setText('#docToday', today);
    setText('#docPending', pending);
    setText('#docTotal', rows.length);
  }

  const LOCATIONS_KEY = 'wms-locations-v1';

  function locationRows() {
    return $$('#locationsTable tbody tr');
  }

  function refreshLocationKpis() {
    const rows = locationRows();
    const warehouses = new Set(rows.map((row) => row.dataset.warehouse).filter(Boolean));
    const halls = new Set(rows.map((row) => `${row.dataset.warehouse}|${row.dataset.hall}`).filter((value) => value.split('|')[1]));
    const racks = new Set(rows.map((row) => `${row.dataset.warehouse}|${row.dataset.hall}|${row.dataset.rack}`).filter((value) => value.split('|')[2]));
    const zones = new Set(rows.map((row) => row.dataset.zone).filter(Boolean));
    const setText = (id, value) => { const el = $(id); if (el) el.textContent = String(value); };
    setText('#locWarehouses', warehouses.size);
    setText('#locHalls', halls.size);
    setText('#locRacks', racks.size);
    setText('#locZones', zones.size);
    setText('#locKpiWarehouses', warehouses.size);
    setText('#locKpiHalls', halls.size);
    setText('#locKpiRacks', racks.size);
    setText('#locKpiZones', zones.size);
    const summary = $('#locationsSummary');
    if (summary) summary.textContent = `${rows.length} موقع معروض · ${warehouses.size} مستودع`;
  }

  function persistLocations() {
    try {
      localStorage.setItem(LOCATIONS_KEY, JSON.stringify(locationRows().map((row) => ({
        warehouse: row.dataset.warehouse || '',
        hall: row.dataset.hall || '',
        rack: row.dataset.rack || '',
        zone: row.dataset.zone || '',
        type: row.dataset.type || 'تخزين عادي'
      }))));
    } catch (_) { /* ignore */ }
  }

  function hydrateLocations() {
    try {
      const raw = localStorage.getItem(LOCATIONS_KEY);
      if (!raw) return;
      const rows = JSON.parse(raw);
      if (!Array.isArray(rows) || !rows.length) return;
      const table = $('#locationsTable');
      if (!table) return;
      table.tBodies[0].innerHTML = '';
      rows.forEach((item) => {
        const row = document.createElement('tr');
        row.dataset.warehouse = item.warehouse || '';
        row.dataset.hall = item.hall || '';
        row.dataset.rack = item.rack || '';
        row.dataset.zone = item.zone || '';
        row.dataset.type = item.type || 'تخزين عادي';
        row.innerHTML = `<td class="strong">${escapeHtml(item.warehouse || '')}</td><td>${escapeHtml(item.hall || '')}</td><td>${escapeHtml(item.rack || '')}</td><td>${escapeHtml(item.zone || '')}</td><td>${escapeHtml(item.type || '')}</td><td class="num">—</td><td><span class="badge badge-green"><span class="dot"></span>متاح</span></td><td><div class="row-actions"><button class="row-action" data-action="location-remove" aria-label="حذف الموقع"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-close"></use></svg></button></div></td>`;
        table.tBodies[0].appendChild(row);
      });
      refreshLocationKpis();
    } catch (_) { /* ignore */ }
  }

  document.addEventListener('click', (event) => {
    const closeButton = event.target.closest('[data-close]');
    if (closeButton) {
      closeModal(closeButton.dataset.close);
      return;
    }
    const saveButton = event.target.closest('[data-save]');
    if (!saveButton) return;
    const modalId = saveButton.dataset.save;
    if (saveButton) {
      if (modalId === 'columnsModal') {
        saveInventoryColumns();
        return;
      }
      if (modalId === 'tableModal') {
        const name = $('#tableName')?.value.trim();
        const fields = $$('#tableFields .form-row').map((row) => ({
          name: row.querySelector('input')?.value.trim() || '',
          type: row.querySelector('select')?.value || 'نص',
          required: Boolean(row.querySelector('input[type="checkbox"]')?.checked)
        })).filter((field) => field.name);
        if (!name) { showToast('اسم الجدول مطلوب.'); return; }
        if (!fields.length) { showToast('أضف حقلًا واحدًا على الأقل.'); return; }
        const typesSummary = Array.from(new Set(fields.map((field) => field.type))).join('، ');
        const modal = document.getElementById(modalId);
        if (modal.dataset.mode === 'edit') {
          const row = $$('#tablesTable tbody tr').find((item) => item.dataset.tableName === modal.dataset.tableName);
          if (row) {
            row.dataset.tableCount = String(fields.length);
            row.dataset.tableTypes = typesSummary;
            row.children[0].innerHTML = `<span class="strong">${escapeHtml(name)}</span>`;
            row.children[1].textContent = String(fields.length);
            row.children[3].textContent = typesSummary;
            row.children[4].textContent = 'الآن';
          }
          showToast('تم تحديث تعريف الجدول.');
        } else {
          insertTableRow('tablesTable', [
            `<span class="strong">${escapeHtml(name)}</span>`,
            String(fields.length),
            '0',
            escapeHtml(typesSummary),
            'الآن',
            '<span class="badge badge-green"><span class="dot"></span>نشط</span>',
            `<div class="row-actions"><button class="row-action" data-action="edit-table" aria-label="تعديل"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-edit"></use></svg></button></div>`
          ]);
          showToast('تم إنشاء الجدول الديناميكي بنجاح.');
        }
        closeModal(modalId);
        return;
      }
      if (modalId === 'documentModal') {
        const title = $('#docTitle')?.value.trim();
        if (!title) { invalidField($('#docTitle'), 'عنوان الوثيقة مطلوب.'); return; }
        const type = $('#docType')?.value || 'مستند داخلي';
        const ref = $('#docRef')?.value.trim() || `DOC-2026-${String(documentsSeq + 1).padStart(4, '0')}`;
        const related = $('#docRelated')?.value.trim() || '—';
        const date = formatDateInput($('#docDate')?.value);
        const status = $('#docStatus')?.value || 'قيد التسجيل';
        documentsSeq += 1;
        const table = $('#documentsTable');
        if (!table) return;
        const statusClass = status === 'مصدّق' ? 'badge-green' : status === 'منتهي' ? 'badge-neutral' : 'badge-amber';
        const row = document.createElement('tr');
        row.dataset.docType = type;
        row.dataset.docDate = date;
        row.innerHTML = `<td class="strong">${escapeHtml(ref)}</td><td>${escapeHtml(type)}</td><td>${escapeHtml(title)}</td><td>${escapeHtml(related)}</td><td class="muted">${escapeHtml(date)}</td><td><span class="badge ${statusClass}"><span class="dot"></span>${escapeHtml(status)}</span></td><td><div class="row-actions"><button class="row-action" data-action="row-detail" aria-label="عرض التفاصيل"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-eye"></use></svg></button></div></td>`;
        table.tBodies[0].insertBefore(row, table.tBodies[0].firstChild);
        refreshDocumentsKpis();
        showToast(`تم تسجيل الوثيقة ${ref} بنجاح.`);
        closeModal(modalId);
        return;
      }
      if (modalId === 'userModal') {
        const modal = document.getElementById(modalId);
        const username = $('#newUsername')?.value.trim();
        if (!username) { invalidField($('#newUsername'), 'اسم المستخدم مطلوب.'); return; }
        const role = $('#newRole')?.value || 'مستخدم';
        const status = $('#newUserStatus')?.value || 'نشط';
        const roleClass = role === 'مدير' ? 'badge-teal' : role === 'مستخدم' || role === 'عرض فقط' ? 'badge-neutral' : 'badge-blue';
        const statusClass = status === 'نشط' ? 'badge-green' : status === 'معطل' ? 'badge-amber' : 'badge-neutral';
        if (modal.dataset.mode === 'edit') {
          const row = $$('#usersTable tbody tr').find((item) => item.dataset.userUsername === modal.dataset.username);
          if (row) {
            row.dataset.userUsername = username;
            row.dataset.userRole = role;
            row.dataset.userStatus = status;
            row.children[0].innerHTML = `<div class="item-title">${escapeHtml(username)}</div><div class="item-code">${escapeHtml(username)}</div>`;
            row.children[1].innerHTML = `<span class="badge ${roleClass}">${escapeHtml(role)}</span>`;
            row.children[2].innerHTML = `<span class="badge ${statusClass}"><span class="dot"></span>${escapeHtml(status)}</span>`;
          }
          modal.dataset.mode = '';
          refreshUsersSummary();
          showToast('تم تحديث بيانات الحساب بنجاح.');
          closeModal(modalId);
          return;
        }
        const row = document.createElement('tr');
        row.dataset.userUsername = username;
        row.dataset.userRole = role;
        row.dataset.userStatus = status;
        row.innerHTML = `<td><div class="item-title">${escapeHtml(username)}</div><div class="item-code">${escapeHtml(username)}</div></td><td><span class="badge ${roleClass}">${escapeHtml(role)}</span></td><td><span class="badge ${statusClass}"><span class="dot"></span>${escapeHtml(status)}</span></td><td class="muted">الآن</td><td>ثابت</td><td><div class="row-actions"><button class="row-action" data-action="edit-user" aria-label="تعديل"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-edit"></use></svg></button></div></td>`;
        $('#usersTable tbody').insertBefore(row, $('#usersTable tbody').firstChild);
        modal.dataset.mode = '';
        refreshUsersSummary();
        showToast(`تم إنشاء حساب ${username} بنجاح.`);
        closeModal(modalId);
        return;
      }
      if (modalId === 'maintenanceModal') {
        const asset = $('#maintenanceAsset')?.value.trim();
        if (!asset) { invalidField($('#maintenanceAsset'), 'حدد الأصل أو الصنف قبل الحفظ.'); return; }
        const type = $('#maintenanceType')?.value || 'دورية';
        const priority = $('#maintenancePriority')?.value || 'عادية';
        const team = $('#maintenanceTeam')?.value || 'فريق الصيانة';
        const due = formatDateInput($('#maintenanceDue')?.value);
        const priorityClass = priority === 'عالية' ? 'badge-red' : priority === 'منخفضة' ? 'badge-blue' : 'badge-amber';
        maintenanceSeq += 1;
        const ref = `MNT-2026-${String(maintenanceSeq).padStart(5, '0')}`;
        insertTableRow('maintenanceTable', [
          `<span class="strong">${ref}</span>`,
          escapeHtml(asset),
          escapeHtml(type),
          `<span class="badge ${priorityClass}">${escapeHtml(priority)}</span>`,
          escapeHtml(team),
          `<span class="muted">${escapeHtml(due)}</span>`,
          '<span class="badge badge-amber"><span class="dot"></span>مفتوح</span>',
          '<div class="row-actions"><button class="row-action" data-action="row-detail" aria-label="تفاصيل"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-eye"></use></svg></button></div>'
        ]);
        showToast(`تم إنشاء الأمر ${ref} بنجاح.`);
        closeModal(modalId);
        return;
      }
      if (modalId === 'custodyModal') {
        const employee = $('#custodyEmployee')?.value.trim();
        const asset = $('#custodyAsset')?.value.trim();
        if (!employee) { invalidField($('#custodyEmployee'), 'حدد الموظف المسؤول.'); return; }
        if (!asset) { invalidField($('#custodyAsset'), 'حدد الأصل أو الصنف.'); return; }
        const department = $('#custodyDepartment')?.value || '—';
        const type = $('#custodyType')?.value || 'استخدام داخلي';
        const due = formatDateInput($('#custodyDate')?.value);
        custodySeq += 1;
        const ref = `CTY-2026-${String(custodySeq).padStart(4, '0')}`;
        insertTableRow('custodyTable', [
          `<div class="item-title">${escapeHtml(employee)}</div><div class="item-code">${escapeHtml(ref)}</div>`,
          escapeHtml(department),
          escapeHtml(asset),
          escapeHtml(type),
          '<span class="muted">اليوم</span>',
          `<span class="muted">${escapeHtml(due)}</span>`,
          '<span class="badge badge-green"><span class="dot"></span>نشط</span>',
          '<div class="row-actions"><button class="row-action" data-action="row-detail" aria-label="تفاصيل"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-eye"></use></svg></button></div>'
        ]);
        showToast(`تم تسجيل العهدة ${ref} بنجاح.`);
        closeModal(modalId);
        return;
      }
      if (modalId === 'requestModal') {
        addRequestRow();
        showToast('تم تسجيل الطلب ووجّه إلى الفريق المختص.');
        closeModal(modalId);
        return;
      }
      if (modalId === 'inspectionModal') {
        addInspectionRow();
        showToast('تم تسجيل الفحص وثبت في السجل.');
        closeModal(modalId);
        return;
      }
      if (modalId === 'putawayModal') {
        addPutawayRow();
        showToast('تم إضافة المهمة إلى قائمة التخزين.');
        closeModal(modalId);
        return;
      }
      showToast('تم حفظ التغييرات.');
      closeModal(modalId);
    }
  });
  document.addEventListener('click', (event) => {
    const overlay = event.target.closest('.modal-overlay');
    if (overlay && event.target === overlay && overlay.id) {
      closeModal(overlay.id);
    }
  });

  /* ----------------------------------------------------------
     سجلات الأقسام
     ---------------------------------------------------------- */
  const HISTORY_DATA = {
    maintenance: {
      title: 'سجل أوامر الصيانة',
      headers: ['رقم الأمر', 'الأصل', 'النوع', 'الاستحقاق', 'الحالة'],
      rows: [
        ['MNT-2026-000021', 'جهاز ضغط الهواء', 'دورية', 'اليوم', 'قيد التنفيذ'],
        ['MNT-2026-000019', 'مكيف سبليت — قاعة الإدارية', 'دورية', 'غدًا', 'منتظر قطع غيار'],
        ['MNT-2026-000017', 'مولد ديزل 50 كيلو', 'فحص', '12 ديسمبر', 'مكتمل'],
        ['MNT-2026-000015', 'مضخة ماء — قاعة المعدات', 'إصلاح', 'اليوم', 'بانتظار قطع غيار'],
        ['MNT-2026-000012', 'ثلاجة عرض باردة', 'دورية', '11 ديسمبر', 'مكتمل']
      ]
    },
    custody: {
      title: 'سجل العهد',
      headers: ['الموظف', 'القسم', 'العنصر', 'من', 'إلى', 'الإرجاع'],
      rows: [
        ['سارة حسن', 'الإدارة', 'جهاز تكييف ياتكي', 'المستودع الرئيسي', 'قاعة الإدارية', 'غير محدد'],
        ['محمد علي', 'الصيانة', 'مضخة ماء 2 حصان', 'المستودع الرئيسي', 'قاعة الماكينات', 'غير محدد'],
        ['نورة عبدالله', 'المخزون', 'كرتن بلاستيك', 'المستودع الرئيسي', 'قاعة التعبئة', '13 ديسمبر'],
        ['سارة حسن', 'الإدارة', 'جهاز حاسوب محمول', 'المستودع الرئيسي', 'مكتب الإدارة', '15 ديسمبر'],
        ['محمد علي', 'الصيانة', 'مفتاح مولد', 'قاعة المولدات', 'مكتب الصيانة', '12 ديسمبر']
      ]
    },
    labels: {
      title: 'سجل الطباعة',
      headers: ['رقم الطباعة', 'النوع', 'المرجع', 'الكمية', 'الطابع الزمني'],
      rows: [
        ['LBL-2026-000142', 'أصل فردي', 'Global ID 1057', '1', 'اليوم 09:20'],
        ['LBL-2026-000141', 'موقع', 'رف 3 — قاعة الأجهزة', '1', 'اليوم 09:18'],
        ['LBL-2026-000140', 'صنف كمّي', 'IC-2400-001', '20', 'اليوم 09:05'],
        ['LBL-2026-000138', 'أصل فردي', 'Global ID 1062', '1', 'أمس 15:40'],
        ['LBL-2026-000137', 'موقع', 'رف 1 — قاعة الماكينات', '2', 'أمس 15:22']
      ]
    }
  };

  function openHistory(kind) {
    const data = HISTORY_DATA[kind];
    if (!data || !$('#historyModalBody')) return;
    $('#historyModalTitle').textContent = data.title;
    const rows = data.rows.map((row) => (
      `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
    )).join('');
    $('#historyModalBody').innerHTML = `<div class="table-wrap"><table class="data-table"><thead><tr>${data.headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div><div class="table-footer"><span>عرض ${data.rows.length} من آخر الإدخالات</span></div>`;
    openModal('historyModal');
  }

  /* ----------------------------------------------------------
     أغطية التصفية في مخزون الأصناف
     ---------------------------------------------------------- */
  const inventoryTabs = $$('.inventory-tabs .tab');
  function updateInventoryEmpty() {
    const empty = $('#inventoryEmpty');
    if (!empty) return;
    const visible = $$('#inventoryTable tbody tr').filter((row) => (
      !row.classList.contains('is-hidden') && !row.classList.contains('tab-hidden') && !row.classList.contains('page-hidden')
    )).length;
    empty.hidden = visible !== 0;
  }

  let inventoryPage = 1;
  const INVENTORY_PAGE_SIZE = 3;

  function setInventoryPage(page) {
    inventoryPage = Math.max(1, Math.min(3, page));
    $$('#inventoryTable tbody tr').forEach((row) => {
      row.classList.toggle('page-hidden', Number(row.dataset.page || 1) !== inventoryPage);
    });
    $$('.pagination .page-btn[data-page]').forEach((button) => {
      const isActive = Number(button.dataset.page) === inventoryPage;
      button.classList.toggle('active', isActive);
      if (isActive) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    const prev = $('.pagination [data-action="page-prev"]');
    const next = $('.pagination [data-action="page-next"]');
    if (prev) prev.disabled = inventoryPage === 1;
    if (next) next.disabled = inventoryPage === 3;
    updateInventoryEmpty();
  }

  const COLUMN_DEFS = [
    { key: 'code', label: 'الرمز' },
    { key: 'name', label: 'الصنف' },
    { key: 'category', label: 'الفئة' },
    { key: 'unit', label: 'الوحدة' },
    { key: 'stock', label: 'الرصيد' },
    { key: 'available', label: 'متاح' },
    { key: 'reserved', label: 'محجوز' },
    { key: 'location', label: 'الموقع' },
    { key: 'status', label: 'الحالة' },
    { key: 'updated', label: 'آخر تحديث' }
  ];
  const COLUMNS_KEY = 'wms-columns-v1';

  function hiddenColumns() {
    try {
      const raw = localStorage.getItem(COLUMNS_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((index) => Number.isInteger(index) && index >= 0 && index < COLUMN_DEFS.length);
    } catch (error) {
      return [];
    }
  }

  function applyInventoryColumns() {
    const hidden = hiddenColumns();
    let rule = '';
    hidden.forEach((index) => {
      const column = COLUMN_DEFS[index];
      if (column) rule += `#inventoryTable [data-col="${column.key}"]{display:none;}`;
    });
    let styleElement = document.getElementById('dynamicColumns');
    if (!styleElement) {
      styleElement = document.createElement('style');
      styleElement.id = 'dynamicColumns';
      document.head.appendChild(styleElement);
    }
    styleElement.textContent = rule;
  }

  function openColumnsModal() {
    const list = $('#columnsList');
    if (!list) return;
    const hidden = new Set(hiddenColumns());
    list.innerHTML = COLUMN_DEFS.map((column, index) => `
      <label class="column-toggle">
        <input type="checkbox" data-column="${index}" ${hidden.has(index) ? '' : 'checked'}>
        <span>${escapeHtml(column.label)}</span>
      </label>`).join('');
    openModal('columnsModal');
  }

  function saveInventoryColumns() {
    const boxes = $$('#columnsList input[type="checkbox"]');
    const hidden = boxes.filter((box) => !box.checked).map((box) => Number(box.dataset.column));
    try {
      if (hidden.length) localStorage.setItem(COLUMNS_KEY, JSON.stringify(hidden));
      else localStorage.removeItem(COLUMNS_KEY);
    } catch (error) { /* ignore */ }
    applyInventoryColumns();
    closeModal('columnsModal');
    showToast('تم تحديث أعمدة القائمة المعروضة.');
  }

  function selectedInventoryRows() {
    return $$('#inventoryTable tbody tr').filter((row) => row.querySelector('.row-check')?.checked);
  }

  function refreshSelection() {
    const count = selectedInventoryRows().length;
    const bar = $('#selectionBar');
    const counter = $('#selectionCount');
    if (counter) counter.textContent = String(count);
    if (bar) bar.classList.toggle('is-hidden', count === 0);
    const all = $('#selectAll');
    if (all) all.checked = count > 0 && count === $$('#inventoryTable tbody tr').length;
  }

  function applyInventoryFilters() {
    const query = ($('#inventorySearch')?.value || '').trim().toLowerCase();
    const category = $('#categoryFilter')?.value || '';
    const warehouse = $('#warehouseFilter')?.value || '';
    const status = $('#statusFilter')?.value || '';
    $$('#inventoryTable tbody tr').forEach((row) => {
      const haystack = [
        row.dataset.code || '', row.dataset.name || '', row.dataset.category || '',
        row.dataset.location || '', row.dataset.status || ''
      ].join(' ').toLowerCase();
      const matchesQuery = !query || haystack.includes(query);
      const matchesCategory = !category || category === 'جميع الفئات' || row.dataset.category === category;
      const matchesWarehouse = !warehouse || warehouse === 'جميع المستودعات' || (row.dataset.location || '').includes(warehouse);
      const matchesStatus = !status || status === 'جميع الحالات' || row.dataset.status === status;
      row.classList.toggle('is-hidden', !(matchesQuery && matchesCategory && matchesWarehouse && matchesStatus));
    });
    updateInventoryEmpty();
  }

  $('#inventoryTable')?.addEventListener('change', (event) => {
    const check = event.target.closest('.row-check');
    if (!check) return;
    refreshSelection();
  });
  $('#selectAll')?.addEventListener('change', (event) => {
    const checked = event.target.checked;
    $$('#inventoryTable tbody tr').forEach((row) => {
      const box = row.querySelector('.row-check');
      if (!box) return;
      box.checked = checked;
    });
    refreshSelection();
  });
  inventoryTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const mode = tab.dataset.tab || 'all';
      inventoryTabs.forEach((item) => {
        const isActive = item === tab;
        item.classList.toggle('active', isActive);
        item.setAttribute('aria-selected', String(isActive));
      });
      $$('#inventoryTable tbody tr').forEach((row) => {
        const status = row.dataset.status || '';
        const verified = row.dataset.verified || '';
        const hide = (mode === 'low' && !status.includes('منخفض'))
          || (mode === 'moving' && !status.includes('محجوز'))
          || (mode === 'unverified' && verified !== 'غير');
        row.classList.toggle('tab-hidden', mode !== 'all' && hide);
      });
      updateInventoryEmpty();
    });
  });

  ['#inventorySearch', '#categoryFilter', '#warehouseFilter', '#statusFilter'].forEach((selector) => {
    $(selector)?.addEventListener('input', applyInventoryFilters);
    $(selector)?.addEventListener('change', applyInventoryFilters);
  });

  /* ----------------------------------------------------------
     إجراءات الواجهة
     ---------------------------------------------------------- */
  document.addEventListener('click', (event) => {
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl || busy) return;
    const action = actionEl.dataset.action;

    if (action === 'search') {
      event.preventDefault();
      openSearch();
      return;
    }

    if (action === 'reset-filters') {
      ['#inventorySearch', '#categoryFilter', '#warehouseFilter', '#statusFilter', '#dateFilter'].forEach((selector) => {
        const el = $(selector);
        if (el) el.value = selector.includes('Search') ? '' : el.options[0].value;
      });
      $$('#inventoryTable tbody tr').forEach((row) => row.classList.remove('tab-hidden'));
      $$('.inventory-tabs .tab').forEach((tab) => {
        const isActive = tab.dataset.tab === 'all';
        tab.classList.toggle('active', isActive);
        tab.setAttribute('aria-selected', String(isActive));
      });
      updateInventoryEmpty();
      showToast('تم مسح عوامل التصفية.');
      return;
    }

    if (action === 'save-view') {
      showToast('تم حفظ الإعدادات كعرض مخصص.');
      return;
    }

    if (action === 'import') {
      showToast('سيقوم مستند Excel بعرض معاينة والتحقق من الصفوف قبل الاستيراد.');
      return;
    }

    if (action === 'export') {
      const view = actionEl.closest('.view')?.dataset.view || 'inventory';
      const table = view === 'cost' ? $('#costTable') : $('#inventoryTable');
      if (table) {
        setBusy(true, 'جارٍ تجهيز ملف التصدير…');
        window.setTimeout(() => {
          downloadCsv(view === 'cost' ? 'التكلفة-و-الاستهلاك.csv' : 'المخزون.csv', tableToCsv(table));
          setBusy(false);
          showToast('تم تجهيز ملف CSV للتنزيل.');
        }, 350);
        return;
      }
      showToast('لا توجد بيانات متاحة للتصدير.');
      return;
    }

    if (action === 'row-more') {
      const row = actionEl.closest('tr');
      const name = row?.dataset.name || row?.querySelector('.item-title')?.textContent || 'الصنف';
      $('#transferItem') && ($('#transferItem').value = name);
      $('#transferQty') && ($('#transferQty').value = '1');
      openModal('transferModal');
      showToast('تم تحضير نقل هذا الصنف؛ أكمل البيانات ثم أرسل للموافقة.');
      return;
    }

    if (action === 'row-detail') {
      const row = actionEl.closest('tr');
      if (!row) return;
      const table = row.closest('table');
      const headers = table ? Array.from(table.querySelectorAll('thead th')).map((th) => th.textContent.trim()).filter(Boolean) : [];
      const cells = Array.from(row.children).filter((cell) => !cell.querySelector('.row-actions'));
      const rows = cells.map((cell, index) => {
        const label = headers[index] && headers[index] !== 'إجراءات' ? headers[index] : `الحقل ${index + 1}`;
        const value = cell.innerText || cell.textContent || '';
        return `<tr><th scope="row">${escapeHtml(label)}</th><td>${escapeHtml(value.trim())}</td></tr>`;
      }).join('');
      $('#rowDetailTitle').textContent = cells[0] ? `تفاصيل: ${(cells[0].textContent || '').trim()}` : 'تفاصيل السجل';
      $('#rowDetailBody').innerHTML = `<div class="table-wrap"><table class="data-table"><tbody>${rows}</tbody></table></div>`;
      openModal('rowDetailModal');
      return;
    }

    if (action === 'settings') {
      navigate('settings');
      return;
    }

    if (action === 'new-document') {
      openModal('documentModal');
      return;
    }

    if (action === 'document-remove') {
      const row = actionEl.closest('tr');
      if (!row) return;
      row.remove();
      refreshDocumentsKpis();
      showToast('تم إزالة الوثيقة من السجل.');
      return;
    }

    if (action === 'document-seed') {
      const table = $('#documentsTable');
      if (!table) return;
      if (table.tBodies[0].rows.length) { showToast('لا حاجة إلى التعبئة.'); return; }
      const seeds = [
        ['استلام', 'ورقة استلام شحنة مكيفات', 'IC-2400-001', 'اليوم 09:15', 'مصدّق'],
        ['نقل', 'طلب نقل 24 وحدة', 'IC-2400-001', 'اليوم 08:20', 'قيد الموافقة'],
        ['صيانة', 'أمر صيانة دوري لمضخة الهواء', 'جهاز ضغط الهواء', '12 ديسمبر', 'قيد التنفيذ']
      ];
      seeds.forEach((seed) => {
        const row = document.createElement('tr');
        row.dataset.docType = seed[0];
        row.dataset.docDate = seed[3];
        row.innerHTML = `<td class="strong">DOC-2026-${String(table.tBodies[0].rows.length + 1).padStart(4, '0')}</td><td>${escapeHtml(seed[0])}</td><td>${escapeHtml(seed[1])}</td><td>${escapeHtml(seed[2])}</td><td class="muted">${escapeHtml(seed[3])}</td><td><span class="badge ${seed[4] === 'مصدّق' ? 'badge-green' : seed[4] === 'قيد التنفيذ' ? 'badge-blue' : 'badge-amber'}"><span class="dot"></span>${escapeHtml(seed[4])}</span></td><td><div class="row-actions"><button class="row-action" data-action="row-detail" aria-label="عرض التفاصيل"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-eye"></use></svg></button></div></td>`;
        table.tBodies[0].appendChild(row);
      });
      refreshDocumentsKpis();
      showToast('تمت تهيئة وثائق عرضية.');
      return;
    }

    if (action === 'location-add') {
      const hall = $('#locHall')?.value.trim();
      const rack = $('#locRack')?.value.trim();
      if (!hall || !rack) { showToast('حدد اسم القاعة والرف قبل الإضافة.'); return; }
      const warehouse = $('#locWarehouse')?.value || 'المستودع الرئيسي';
      const zone = $('#locZone')?.value || 'تخزين عام';
      const type = $('#locType')?.value || 'تخزين عادي';
      const capacity = $('#locCapacity')?.value || '50';
      const table = $('#locationsTable');
      if (!table) return;
      const row = document.createElement('tr');
      row.dataset.warehouse = warehouse;
      row.dataset.hall = hall;
      row.dataset.rack = rack;
      row.dataset.zone = zone;
      row.dataset.type = type;
      row.innerHTML = `<td class="strong">${escapeHtml(warehouse)}</td><td>${escapeHtml(hall)}</td><td>${escapeHtml(rack)}</td><td>${escapeHtml(zone)}</td><td>${escapeHtml(type)}</td><td class="num">${escapeHtml(capacity)}</td><td><span class="badge badge-green"><span class="dot"></span>متاح</span></td><td><div class="row-actions"><button class="row-action" data-action="location-remove" aria-label="حذف الموقع"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-close"></use></svg></button></div></td>`;
      table.tBodies[0].insertBefore(row, table.tBodies[0].firstChild);
      refreshLocationKpis();
      persistLocations();
      showToast(`تمت إضافة ${warehouse} · ${hall} · ${rack}.`);
      return;
    }

    if (action === 'location-seed') {
      const table = $('#locationsTable');
      if (!table) return;
      if (table.tBodies[0].rows.length) {
        showToast('لا حاجة إلى التعبئة؛ يوجد مواقع مسجّلة.');
        return;
      }
      const seeds = [
        ['المستودع الرئيسي', 'قاعة الأجهزة', 'رف 3', 'تخزين عام', 'تخزين عادي', '40'],
        ['المستودع الرئيسي', 'قاعة التبريد', 'رف 1', 'التبريد · رف 2', 'تبريد', '20'],
        ['مستودع الصيانة', 'قاعة المعدات', 'رف 3', 'قاعة الصيانة · رف 4', 'تخزين عادي', '25']
      ];
      seeds.forEach((seed) => {
        const row = document.createElement('tr');
        row.dataset.warehouse = seed[0];
        row.dataset.hall = seed[1];
        row.dataset.rack = seed[2];
        row.dataset.zone = seed[3];
        row.dataset.type = seed[4];
        row.innerHTML = `<td class="strong">${escapeHtml(seed[0])}</td><td>${escapeHtml(seed[1])}</td><td>${escapeHtml(seed[2])}</td><td>${escapeHtml(seed[3])}</td><td>${escapeHtml(seed[4])}</td><td class="num">${escapeHtml(seed[5])}</td><td><span class="badge badge-green"><span class="dot"></span>متاح</span></td><td><div class="row-actions"><button class="row-action" data-action="location-remove" aria-label="حذف الموقع"><svg class="icon icon-sm" aria-hidden="true"><use href="#i-close"></use></svg></button></div></td>`;
        table.tBodies[0].insertBefore(row, table.tBodies[0].firstChild);
      });
      refreshLocationKpis();
      persistLocations();
      showToast('تمت تهيئة مواقع عرضية.');
      return;
    }

    if (action === 'location-remove') {
      const row = actionEl.closest('tr');
      if (!row) return;
      row.remove();
      refreshLocationKpis();
      persistLocations();
      showToast('تم حذف الموقع من الهيكل.');
      return;
    }

    if (action === 'notifications-read') {
      $$('.notification-item').forEach((item) => item.classList.add('is-dismissed'));
      showToast('تم تحديد جميع الإشعارات كمقروءة.');
      return;
    }

    if (action === 'page-prev') {
      setInventoryPage(inventoryPage - 1);
      return;
    }

    if (action === 'page-next') {
      setInventoryPage(inventoryPage + 1);
      return;
    }

    if (action && action.startsWith('page-')) {
      const page = Number(action.slice(5));
      if (!Number.isNaN(page)) setInventoryPage(page);
      return;
    }

    if (action === 'quick-report') {
      navigate('reports');
      return;
    }

    if (action === 'new-movement') {
      navigate('transfer');
      return;
    }

    if (action === 'new-maintenance') {
      openModal('maintenanceModal');
      return;
    }

    if (action === 'custody') {
      openModal('custodyModal');
      return;
    }

    if (action === 'add-table-field') {
      appendTableFieldRow('نص');
      return;
    }

    if (action === 'remove-table-field') {
      const row = actionEl.closest('.form-row');
      if (row) row.remove();
      return;
    }

    if (action === 'edit-table') {
      const row = actionEl.closest('tr');
      if (!row) return;
      const modal = $('#tableModal');
      const count = Math.max(1, parseInt(row.dataset.tableCount || '3', 10));
      const types = (row.dataset.tableTypes || 'نص').split('،');
      $('#tableName').value = row.dataset.tableName || '';
      $('#tableFields').innerHTML = '';
      for (let index = 0; index < count; index += 1) appendTableFieldRow(types[index % types.length]);
      modal.dataset.mode = 'edit';
      modal.dataset.tableName = row.dataset.tableName || '';
      $('#tableModalTitle').textContent = 'تعديل الجدول';
      openModal('tableModal');
      return;
    }

    if (action === 'new-table') {
      openModal('tableModal');
      return;
    }

    if (action === 'new-transfer') {
      openModal('transferModal');
      return;
    }

    if (action === 'submit-transfer-modal') {
      showToast('تم إرسال طلب النقل إلى مراجعة الإشراف.');
      closeModal('transferModal');
      return;
    }

    if (action === 'new-putaway') {
      openModal('putawayModal');
      return;
    }

    if (action === 'new-request') {
      openModal('requestModal');
      return;
    }

    if (action === 'new-inspection') {
      openModal('inspectionModal');
      return;
    }

    if (action === 'label-batch') {
      openModal('labelBatchModal');
      return;
    }

    if (action === 'confirm-putaway') {
      const row = actionEl.closest('tr');
      if (row) {
        row.classList.add('is-done');
        row.classList.remove('is-selected');
      }
      showToast('تم تأكيد التخزين وثبت الموقع الفعلي.');
      return;
    }

    if (action === 'print-current') {
      openPrintPreview(activeViewId());
      return;
    }

    if (action === 'print-view') {
      openPrintPreview(actionEl.dataset.view);
      return;
    }

    if (action === 'confirm-print') {
      confirmPrint();
      return;
    }

    if (action === 'preview-label-batch') {
      openLabelBatchPreview();
      return;
    }

    if (action === 'print-label-batch') {
      printLabelBatch();
      return;
    }

    if (action === 'edit-user') {
      const row = actionEl.closest('tr');
      if (!row) return;
      const modal = $('#userModal');
      const data = row.dataset;
      $('#newUsername').value = data.userUsername || '';
      $('#newPassword').value = '';
      $('#newPassword').placeholder = 'اترك الحقل فارغًا للاحتفاظ بكلمة المرور الحالية';
      $('#newRole').value = data.userRole || 'مستخدم';
      $('#newUserStatus').value = data.userStatus === 'معطل' ? 'معطل' : 'نشط';
      modal.dataset.mode = 'edit';
      modal.dataset.username = data.userUsername || '';
      $('#userModalTitle').textContent = 'تعديل حساب';
      openModal('userModal');
      return;
    }

    if (action === 'add-user') {
      openModal('userModal');
      return;
    }

    if (action === 'audit-log') {
      navigate('audit');
      return;
    }

    if (action === 'print-label') {
      openModal('labelModal');
      return;
    }
    if (action === 'qr') {
      showToast('بيانات QR تُولَّد من المرجع الفعلي عند الطباعة أو التصدير.');
      return;
    }

    if (action === 'scan') {
      showToast('تم استقبال المسح. سيتم التحقق من المطابقة مع البيانات المتوقعة.');
      return;
    }

    if (action === 'manual-count') {
      const firstInput = $('#stocktakeTable .count-input');
      firstInput?.focus();
      firstInput?.select();
      showToast('اكتب العدد المحسوب في عمود المحسوب؛ يتحدّث الفرق تلقائيًا.');
      return;
    }

    if (action === 'submit-count') {
      const inputs = $$('#stocktakeTable .count-input');
      const invalid = inputs.filter((input) => input.value === '' || Number(input.value) < 0);
      if (invalid.length) {
        showToast('أدخل أعدادًا صحيحة للمحسوب قبل إرسال النتائج.');
        invalid[0]?.focus();
        return;
      }
      showToast('تم إرسال نتائج الجرد لمراجعة الفروق.');
      return;
    }

    if (action === 'finish-count') {
      const unresolved = $$('#stocktakeTable tr').filter((row) => {
        const expected = Number(row.dataset.expected || 0);
        const counted = Number(row.querySelector('.count-input')?.value || 0);
        return counted !== expected;
      }).length;
      if (unresolved) {
        showToast(`لا يمكن إنهاء الجلسة قبل اعتماد ${unresolved} فروق غير معتمدة.`);
        return;
      }
      showToast('تم إغلاق جلسة الجرد بنجاح.');
      return;
    }

    if (action === 'export-xlsx') {
      const source = actionEl.dataset.source || 'inventory';
      const table = source === 'audit' ? $('#auditTable')
        : source === 'report' ? $('#view-reports .report-sheet table')
        : source === 'count' ? $('#stocktakeTable')
        : source === 'cost' ? $('#costTable')
        : $('#inventoryTable');
      const head = table.querySelector('thead');
      const body = table.querySelector('tbody');
      if (!table || !head || !body) {
        showToast('لا توجد بيانات متاحة للتصدير.');
        return;
      }
      const headerCells = Array.from(head.rows[0].cells).filter((cell) => !cell.classList.contains('col-check') && !cell.classList.contains('sr-only') && !cell.querySelector('.sr-only'));
      const headers = headerCells.map((cell) => textOf(cell)).filter((header) => header.trim() !== '');
      const rows = Array.from(body.rows).map((row) => Array.from(row.children)
        .filter((cell) => !cell.querySelector('.row-actions') && !cell.classList.contains('col-check'))
        .map((cell) => textOf(cell)));
      const filenames = {
        inventory: 'قائمة-المخزون.xlsx',
        cost: 'التكلفة-و-الاستهلاك.xlsx',
        audit: 'سجل-التدقيق.xlsx',
        report: 'تقرير-المخزون.xlsx',
        count: 'جلسه-الجرد.xlsx'
      };
      if (!window.WMSXLSX) { showToast('لا يمكن إنشاء ملف Excel في هذا المتصفح.'); return; }
      try {
        const bytes = WMSXLSX.build({ headers, rows, sheetName: source === 'audit' ? 'سجل التدقيق' : source === 'report' ? 'التقرير' : source === 'count' ? 'الجرد' : 'المخزون' });
        const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        if (!window.URL || !URL.createObjectURL) { showToast('لا يمكن تنزيل الملف في هذا المتصفح.'); return; }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filenames[source] || 'تصدير.xlsx';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        showToast('تم تجهيز ملف Excel للتحميل.');
      } catch (error) {
        showToast('تعذّر إنشاء ملف Excel؛ جرّب التصدير بصيغة CSV.');
      }
      return;
    }

    if (action === 'open-columns') {
      openColumnsModal();
      return;
    }

    if (action === 'clear-selection') {
      $$('#inventoryTable .row-check').forEach((box) => { box.checked = false; });
      const all = $('#selectAll');
      if (all) all.checked = false;
      refreshSelection();
      showToast('تم إلغاء تحديد الأصناف.');
      return;
    }

    if (action === 'export-selected') {
      const rows = selectedInventoryRows();
      if (!rows.length) { showToast('لم تحدد أي صنف للتصدير.'); return; }
      const head = $('#inventoryTable').querySelector('thead');
      const headers = Array.from(head.rows[0].cells).filter((cell) => !cell.classList.contains('col-check') && !cell.classList.contains('sr-only') && !cell.querySelector('.sr-only')).map((cell) => textOf(cell));
      const data = rows.map((row) => Array.from(row.children).filter((cell) => !cell.classList.contains('col-check') && !cell.querySelector('.row-actions')).map((cell) => textOf(cell)));
      downloadCsv('الأصناف-المحددة.csv', [headers, ...data].map((line) => line.map(csvCell).join(',')).join('\n'));
      showToast(`تم تجهيز CSV للصنف ${rows.length} المحدد.`);
      return;
    }

    if (action === 'export-count') {
      const table = $('#stocktakeTable');
      if (table) {
        downloadCsv('جلسه-الجرد.csv', tableToCsv(table));
        showToast('تم تجهيز ملف CSV لجلسة الجرد.');
        return;
      }
      showToast('لا توجد جداول جرد للتصدير.');
      return;
    }

    if (action === 'save-count') {
      showToast('تم حفظ حالة الجلسة محليًا للمراجعة.');
      return;
    }

    if (action === 'add-line') {
      showToast('يمكن إضافة بند من قائمة الأصناف أو إدخال Global ID.');
      return;
    }

    if (action === 'save-transfer') {
      showToast('تم حفظ المسودة. لا يتم تغيير الرصيد قبل الموافقة.');
      return;
    }

    if (action === 'submit-transfer') {
      showToast('تم إرسال طلب النقل إلى مراجعة الإشراف.');
      return;
    }

    if (action === 'filter-approvals') {
      showToast('استخدم مرشحات النوع والأولوية والفترة للحد من القائمة.');
      return;
    }

    if (action === 'audit-filter') {
      showToast('يمكن تضييق السجل حسب نوع الحدث أو المستخدم أو الفترة.');
      return;
    }

    if (action === 'export-audit') {
      const table = $('#auditTable');
      if (table) {
        downloadCsv('سجل-التدقيق.csv', tableToCsv(table));
        showToast('تم تجهيز ملف CSV لسجل التدقيق.');
        return;
      }
      showToast('لا توجد أحداث متاحة للتصدير.');
      return;
    }

    if (action === 'backup-history') {
      showToast('تتوفر نسخ احتياطية سابقة في سجل النسخ المحلي.');
      return;
    }

    if (action === 'quick-report') {
      navigate('reports');
      return;
    }

    if (action === 'remove-transfer-line') {
      const row = actionEl.closest('tr');
      if (!row) return;
      row.remove();
      const table = row.parentElement;
      showToast(table && table.rows.length ? 'تم حذف السطر من طلب النقل.' : 'لم تبقَ خطوط في طلب النقل.');
      return;
    }

    if (action === 'review-row') {
      const row = actionEl.closest('tr');
      if (!row) return;
      row.classList.toggle('is-review');
      showToast(row.classList.contains('is-review')
        ? 'تم وضع الصف تحت المراجعة؛ يمكن تصحيح العدد قبل إنهاء الجلسة.'
        : 'أُزيل التصنيف المؤقت للمراجعة من الصف.');
      return;
    }

    if (action === 'restore-backup') {
      const row = actionEl.closest('tr');
      const code = actionEl.dataset.backup;
      if (row && code) {
        setBusy(true, 'جارٍ الاستعادة…');
        window.setTimeout(() => {
          const statusCell = row.children[4];
        if (statusCell) {
          statusCell.innerHTML = '<span class="badge badge-green"><span class="dot"></span>تمت الاستعادة</span>';
          }
          setBusy(false);
          showToast(`تمت استعادة النسخة ${code} إلى قاعدة البيانات المحلية.`);
        }, 1200);
        return;
      }
      showToast('اختر نسخة احتياطية ثم تأكد من نقاط الاستعادة قبل التنفيذ.');
      return;
    }

    if (action === 'reprint-label') {
      const code = actionEl.dataset.label;
      if (!code) return;
      printLabelByCode(code);
      showToast(`جارٍ إعادة طباعة ${code}…`);
      return;
    }

    if (action === 'run-report') {
      const type = $('#reportType')?.value || 'حركة المخزون';
      const reportData = {
        'حركة المخزون': [
          ['مكيف سبليت 24,000', 'IC-2400-001', 'إصدار', '12', 'وحدة', 'قاعة الإدارية'],
          ['مضخة ماء 2 حصان', 'IC-PMP-220', 'إرجاع', '4', 'قطعة', 'قاعة المعدات'],
          ['كرتن بلاستيك', 'IC-CART-02', 'استلام', '120', 'كرتون', 'قاعة التعبئة'],
          ['فلتر هواء', 'IC-FILTER-07', 'تحويل', '24', 'قطعة', 'قاعة الصيانة']
        ],
        'الموجودات حسب الموقع': [
          ['قاعة الأجهزة · رف 1', 'IC-1200-004', '320', 'منخفض'],
          ['قاعة الأجهزة · رف 3', 'IC-2400-001', '1,240', 'متاح'],
          ['قاعة المولدات', 'IC-5000-011', '12', 'متاح'],
          ['قاعة التعبئة', 'IC-CART-02', '1,860', 'متاح']
        ],
        'الأصول في الصيانة': [
          ['جهاز ضغط الهواء', 'MNT-2026-000021', 'دورية', 'قيد التنفيذ'],
          ['مضخة ماء — قاعة المعدات', 'MNT-2026-000015', 'إصلاح', 'بانتظار قطع غيار'],
          ['مكيف سبليت — قاعة الإدارية', 'MNT-2026-000019', 'دورية', 'منتظر قطع غيار']
        ],
        'الاختلافات': [
          ['مكيف سبليت 12,000', 'IC-1200-004', 'المتوقع 120', 'المحسوب 119', '−1'],
          ['مكيف سبليت 24,000', 'IC-2400-001', 'المتوقع 1,240', 'المحسوب 1,238', '−2'],
          ['مولد احتياطي 50 كيلو', 'IC-5000-011', 'المتوقع 12', 'المحسوب 12', '0']
        ]
      };
      const reportTable = $('#view-reports .report-sheet table');
      const rows = reportData[type] || reportData['حركة المخزون'];
      const headers = {
        'حركة المخزون': ['الصنف / الأصل', 'الرمز', 'نوع الحركة', 'الكمية', 'الوحدة', 'الموقع'],
        'الموجودات حسب الموقع': ['الموقع', 'الرمز', 'الكمية', 'الحالة'],
        'الأصول في الصيانة': ['الأصل', 'أمر الصيانة', 'النوع', 'الحالة'],
        'الاختلافات': ['الصنف', 'الرمز', 'المتوقع', 'المحسوب', 'الفروق']
      }[type] || ['الصنف / الأصل', 'الرمز', 'نوع الحركة', 'الكمية', 'الوحدة', 'الموقع'];
      if (reportTable) {
        const body = reportTable.tBodies[0];
        const head = reportTable.tHeads[0];
        if (body) body.innerHTML = rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('');
        if (head) head.innerHTML = `<tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('')}</tr>`;
      }
      const warehouse = $('#reportWarehouse')?.value || 'جميع المستودعات';
      const from = formatDateInput($('#reportDateFrom')?.value);
      const to = formatDateInput($('#reportDateTo')?.value);
      const sheet = $('#view-reports .report-sheet');
      if (sheet) {
        const heading = sheet.querySelector('h2');
        const meta = sheet.querySelector('.report-meta');
        if (heading) heading.textContent = `تقرير ${type}`;
        if (meta) meta.textContent = `الفترة: ${from} – ${to} · ${warehouse}`;
      }
      showToast('تم تحديث معاينة التقرير بناءً على المعايير المحددة.');
      return;
    }

    if (action === 'export-report') {
      const table = $('#view-reports .report-sheet table');
      if (table) {
        downloadCsv('تقرير-المخزون.csv', tableToCsv(table));
        showToast('تم تجهيز ملف CSV للتقرير.');
        return;
      }
      showToast('لا توجد بيانات متاحة للتصدير.');
      return;
    }

    if (action === 'print-report') {
      openPrintPreview('reports');
      return;
    }

    if (action === 'view-all-movements') {
      showToast('عرض سجل الحركات الكامل متاح من تفاصيل الأصل.');
      return;
    }

    if (action === 'upload-attachment') {
      const picker = document.createElement('input');
      picker.type = 'file';
      picker.addEventListener('change', () => {
        const file = picker.files && picker.files[0];
        const list = $('#view-asset .attachment-list');
        if (!file || !list) return;
        const row = document.createElement('div');
        row.className = 'attachment-row';
        const size = file.size > 1048576 ? `${(file.size / 1048576).toFixed(1)} ميجابايت` : `${Math.max(1, Math.round(file.size / 1024))} كيلوبايت`;
        row.innerHTML = `<span class="file-icon"><svg class="icon" aria-hidden="true"><use href="#i-attachment"></use></svg></span><div><strong>${escapeHtml(file.name)}</strong><span>${escapeHtml(file.type || 'ملف')} · ${size} · تم الإرفاق الآن</span></div><span class="badge badge-green"><span class="dot"></span>جديد</span>`;
        list.insertBefore(row, list.firstChild);
        showToast('تم إرفاق الملف بنجاح.');
      });
      picker.click();
      return;
    }

    if (action === 'save-settings') {
      const payload = {
        systemName: $('#systemName')?.value || '',
        systemShort: $('#systemShort')?.value || '',
        logoText: $('#logoText')?.value || '',
        defaultLanguage: $('#defaultLanguage')?.value || '',
        themeMode: $('#themeMode')?.value || '',
        density: $('#density')?.value || '',
        decimalPlaces: $('#decimalPlaces')?.value || '',
        roundingMode: $('#roundingMode')?.value || '',
        reorderPoint: $('#reorderPoint')?.value || '',
        lowStockAlert: $('#lowStockAlert')?.value || '',
        overdueDays: $('#overdueDays')?.value || '',
        approvalLimit: $('#approvalLimit')?.value || '',
        labelPaper: $('#labelPaper')?.value || '',
        textScale: $('#textScale')?.value || 'normal'
      };
      try { localStorage.setItem('wms-settings', JSON.stringify(payload)); } catch (_) { /* ignore */ }
      document.body.dataset.textScale = payload.textScale;
      showToast('تم حفظ الإعدادات وتطبيقها على هذه الجلسة.');
      return;
    }

    if (action === 'maintenance-history') {
      openHistory('maintenance');
      return;
    }

    if (action === 'custody-history') {
      openHistory('custody');
      return;
    }

    if (action === 'label-history') {
      openHistory('labels');
      return;
    }

    if (action === 'print-label-modal') {
      printSingleLabel();
      closeModal('labelModal');
      return;
    }

    if (action === 'export-metadata') {
      const rows = $$('#tablesTable tbody tr').map((row) => (
        Array.from(row.children).filter((cell) => !cell.querySelector('.row-actions')).map((cell) => (cell.innerText || cell.textContent || '').trim())
      ));
      if (!rows.length) { showToast('لا توجد جداول لتصديرها.'); return; }
      downloadCsv('تعريفات-الجداول.csv', [['الجدول', 'عدد الأعمدة', 'عدد السجلات', 'أنواع الحقول', 'آخر تعديل', 'الحالة'], ...rows].map((row) => row.map(csvCell).join(',')).join('\n'));
      showToast('تم تجهيز ملف تعريف الجداول.');
      return;
    }

    if (action === 'run-health') {
      const stamp = $('#healthStamp');
      if (stamp) stamp.textContent = 'آخر فحص: اليوم ' + new Date().toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' });
      showToast('تمت فحوص الصحة، ولا توجد حالات توقيف.');
      return;
    }

    if (action === 'health-report') {
      showToast('جارٍ تجهيز تقرير الصحة.');
      return;
    }

    if (action === 'backup-now') {
      setBusy(true, 'جارٍ إنشاء النسخة الاحتياطية…');
      window.setTimeout(() => {
        setBusy(false);
        showToast('اكتملت النسخة الاحتياطية، وتم تسجيلها في السجل المحلي.');
      }, 1400);
      return;
    }


    if (action === 'notification-more') {
      showToast('لا توجد إشعارات إضافية حاليًا.');
      return;
    }
  });

  /* ----------------------------------------------------------
     لوحة المفاتيح
     ---------------------------------------------------------- */
  function isTypingTarget(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  document.addEventListener('input', (event) => {
    if (event.target.closest('.modal-overlay.open')) modalDirty = true;
    event.target.classList?.remove('invalid');
  }, true);
  document.addEventListener('change', (event) => {
    if (event.target.closest('.modal-overlay.open')) modalDirty = true;
  }, true);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeSearch();
      closeDrawer();
      closeApprovalModal();
      closeNotifications();
      closeUserMenu();
      $$('.modal-overlay.open').forEach((modal) => modal.classList.remove('open'));
      return;
    }

    if (event.key === '/' && !isTypingTarget(event.target)) {
      event.preventDefault();
      openSearch();
      return;
    }

    const modifier = event.ctrlKey || event.metaKey;
    if (modifier && (event.key === 'n' || event.key === 'N')) {
      event.preventDefault();
      const view = $('.view.active')?.dataset.view;
      const opener = view === 'requests' ? '[data-action="new-request"]'
        : view === 'maintenance' ? '[data-action="new-maintenance"]'
        : view === 'users' ? '[data-action="add-user"]'
        : view === 'documents' ? '[data-action="new-document"]'
        : view === 'tables' ? '[data-action="new-table"]' : '[data-action="new-item"]';
      document.querySelector(opener)?.click();
      return;
    }

    if (modifier && (event.key === 's' || event.key === 'S')) {
      const openModal = $$('.modal-overlay.open').find((modal) => modal.querySelector('[data-save], #itemModalSave'));
      if (openModal) {
        event.preventDefault();
        const saveButton = openModal.querySelector('[data-save]') || openModal.querySelector('#itemModalSave');
        saveButton?.click();
      } else {
        showToast('لا توجد تغييرات معلّقة للحفظ.');
      }
      return;
    }

    if (modifier && (event.key === 'f' || event.key === 'F')) {
      event.preventDefault();
      openSearch();
      $('#globalSearchInput')?.focus();
      return;
    }

    if (event.key === 'F5') {
      event.preventDefault();
      showToast('تم تحديث البيانات من ذاكرة التطبيق.');
      return;
    }

    if (event.key === 'ArrowDown' && searchOverlay?.classList.contains('open')) {
      const visible = $$('.search-result:not([hidden])', searchResults);
      if (visible.length) {
        event.preventDefault();
        visible[0]?.focus();
      }
    }
  });
  hydrateLocations();
  applyInventoryColumns();
  try {
    const printOptions = JSON.parse(localStorage.getItem(PRINT_OPTIONS_KEY) || 'null');
    if (printOptions && (printOptions.orientation === 'portrait' || printOptions.orientation === 'landscape')) {
      if ($('#printOrientation')) $('#printOrientation').value = printOptions.orientation;
      if ($('#printMargin')) $('#printMargin').value = printOptions.margin || 'normal';
    }
  } catch (error) { /* ignore */ }

  try {
    const raw = localStorage.getItem('wms-settings');
    if (!raw) { /* no saved settings */ }
    else {
    const saved = JSON.parse(raw);
    if (saved) {
    [['systemName', '#systemName'], ['systemShort', '#systemShort'], ['logoText', '#logoText'], ['defaultLanguage', '#defaultLanguage'], ['themeMode', '#themeMode'], ['density', '#density'], ['decimalPlaces', '#decimalPlaces'], ['roundingMode', '#roundingMode'], ['reorderPoint', '#reorderPoint'], ['lowStockAlert', '#lowStockAlert'], ['overdueDays', '#overdueDays'], ['approvalLimit', '#approvalLimit'], ['labelPaper', '#labelPaper'], ['textScale', '#textScale']].forEach((pair) => {
      const element = $(pair[1]);
      if (element && saved[pair[0]] != null) element.value = saved[pair[0]];
    });
    }
    }
  } catch (_) { /* ignore */ }

  const textScale = $('#textScale')?.value || 'normal';
  document.body.dataset.textScale = textScale;
  try { localStorage.setItem('wms-text-scale', textScale); } catch (error) { /* ignore */ }

  setInventoryPage(1);

})();
