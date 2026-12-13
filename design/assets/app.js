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
      ? Array.from(head.querySelectorAll('th')).map((th) => textOf(th)).filter(Boolean)
      : [];
    const body = table.tBodies[0] || table.querySelector('tbody');
    const rows = body
      ? Array.from(body.querySelectorAll('tr')).map((row) => Array.from(row.querySelectorAll('td')).map(cellText))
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
        ['كثافة الواجهة', controlValue('#density')]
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
    setModal(id, true);
  }

  function closeModal(id) {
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
    showToast('تم إنشاء الصنف بنجاح.');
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

  document.addEventListener('click', (event) => {
    const closeButton = event.target.closest('[data-close]');
    if (closeButton) {
      closeModal(closeButton.dataset.close);
      return;
    }
    const saveButton = event.target.closest('[data-save]');
    if (saveButton) {
      const modalId = saveButton.dataset.save;
      const messages = {
        userModal: 'تم إنشاء المستخدم بنجاح.',
        maintenanceModal: 'تم إنشاء أمر الصيانة.',
        custodyModal: 'تم تسجيل العهدة.',
        tableModal: 'تم إنشاء الجدول الديناميكي.',
        transferModal: 'تم حفظ المسودة، ويمكن إرسالها للموافقة لاحقًا.',
        requestModal: 'تم تسجيل الطلب ووجّه إلى الفريق المختص.',
        inspectionModal: 'تم تسجيل الفحص وثبت في السجل.',
        putawayModal: 'تم إضافة المهمة إلى قائمة التخزين.'
      };
      if (modalId === 'requestModal') addRequestRow();
      if (modalId === 'inspectionModal') addInspectionRow();
      if (modalId === 'putawayModal') addPutawayRow();
      showToast(messages[modalId] || 'تم حفظ التغييرات.');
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
     إجراءات الواجهة
     ---------------------------------------------------------- */
  document.addEventListener('click', (event) => {
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;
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
      showToast('جارٍ تجهيز ملف Excel…');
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

    if (action === 'save-count' || action === 'export-count') {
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
      showToast('جارٍ تجهيز ملف CSV لسجل التدقيق…');
      return;
    }

    if (action === 'backup-history') {
      showToast('تتوفر نسخ احتياطية سابقة في سجل النسخ المحلي.');
      return;
    }

    if (action === 'run-report') {
      showToast('تم تحديث معاينة التقرير بناءً على المعايير المحددة.');
      return;
    }

    if (action === 'export-report') {
      showToast('جارٍ تجهيز ملف PDF. سيتم تضمين الهجرة واللامسة وفق إعدادات النظام.');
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
      showToast('يمكن إرفاق ملف من جهازك عند تنفيذ الإضافة الفعلية.');
      return;
    }

    if (action === 'save-settings') {
      showToast('تم حفظ إعدادات النظام.');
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
      showToast('جارٍ تجهيز ملف وصف الجداول…');
      return;
    }

    if (action === 'run-health') {
      showToast('تمت فحوص الصحة، ولا توجد حالات توقيف.');
      return;
    }

    if (action === 'health-report') {
      showToast('جارٍ تجهيز تقرير الصحة.');
      return;
    }

    if (action === 'backup-now') {
      showToast('بدأ إنشاء نسخ احتياطية كاملة…');
      return;
    }

    if (action === 'restore-backup') {
      showToast('اختر نسخة احتياطية للتأكد من النقاط قبل الاستعادة.');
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

    if (event.key === 'ArrowDown' && searchOverlay?.classList.contains('open')) {
      const visible = $$('.search-result:not([hidden])', searchResults);
      if (visible.length) {
        event.preventDefault();
        visible[0]?.focus();
      }
    }
  });
})();
