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
        tableModal: 'تم إنشاء الجدول الديناميكي.'
      };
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
      showToast('وظيفة العد اليدوي متاحة للأصناف الكمية ولأصول الأفراد.');
      return;
    }

    if (action === 'submit-count') {
      showToast('تم إرسال نتائج الجرد لمراجعة الفرق.');
      return;
    }

    if (action === 'finish-count') {
      showToast('لا يمكن إنهاء الجلسة قبل اعتماد جميع الفروق.');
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

    if (action === 'audit-log') {
      showToast('سجل التدقيق متاح من قائمة الإدارة.');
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
      showToast('معاينة الطباعة جاهزة. استخدم إعدادات الطباعة في النافذة التالية.');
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

    if (action === 'maintenance-history' || action === 'custody-history' || action === 'label-history') {
      showToast('سجل العمليات الكامل متاح في قائمة السجلات.');
      return;
    }

    if (action === 'label-batch') {
      showToast('جاهز لطباعة دفعة من العلامات بعد تحديد المدى.');
      return;
    }

    if (action === 'print-label-modal') {
      showToast('تم تجهيز التسمية للطباعة.');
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
