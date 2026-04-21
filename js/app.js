// ─── APP — main UI engine ──────────────────────────────────────────────────────
const App = (() => {
  // ── UI state ──────────────────────────────────────────────────────────────
  let currentPage = 'dashboard';
  let txnFilters  = { type:'all', search:'', startDate:'', endDate:'', categoryId:'', accountId:'' };
  let selectedTxnIds = new Set();
  let reportTab   = 'monthly';
  let reportYear  = new Date().getFullYear();
  let importPreviewRows = [];
  let mobileMenuOpen = false;

  // ── Helpers ───────────────────────────────────────────────────────────────
  const $ = id => document.getElementById(id);
  window.$bm = $; // expose for inline onclick handlers
  const settings = () => Store.getSettings();
  const bc = () => settings().baseCurrency;

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  function openModal(id) {
    const m = $(id);
    if (m) { m.classList.add('open'); document.body.style.overflow = 'hidden'; }
  }
  function closeModal(id) {
    const m = $(id);
    if (m) { m.classList.remove('open'); document.body.style.overflow = ''; }
  }
  function closeAllModals() {
    document.querySelectorAll('.modal-bg').forEach(m => { m.classList.remove('open'); });
    document.body.style.overflow = '';
  }

  function amountClass(type) {
    return type === 'income' ? 'text-income' : type === 'expense' ? 'text-expense' : 'text-transfer';
  }
  function amountSign(type) { return type === 'income' ? '+' : type === 'expense' ? '−' : '⇄'; }

  function catBadge(categoryId) {
    const cat = Store.getCategoryById(categoryId);
    if (!cat) return '<span class="sub-text">—</span>';
    return `<span class="flex-center gap-8" style="gap:5px"><span>${cat.icon}</span><span>${cat.name}</span></span>`;
  }

  function acctLabel(accountId) {
    const a = Store.getAccountById(accountId);
    return a ? a.name : '—';
  }

  function currencySelect(name, selected, cls) {
    const opts = Object.values(CURRENCIES).map(c =>
      `<option value="${c.code}" ${c.code === selected ? 'selected' : ''}>${c.flag} ${c.code} — ${c.name}</option>`
    ).join('');
    return `<select name="${name}" id="${name}" class="select ${cls||''}">${opts}</select>`;
  }

  function showToast(msg, type='success') {
    const t = el('div', `alert alert-${type}`);
    t.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:9999;min-width:260px;box-shadow:var(--shadow-lg);animation:fadeIn .2s ease';
    t.innerHTML = (type==='success'?'✅':type==='danger'?'❌':'⚠️') + ' ' + msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }

  function confirmDialog(msg, cb) {
    const m = $('confirm-modal');
    $('confirm-msg').textContent = msg;
    $('confirm-ok').onclick = () => { closeModal('confirm-modal'); cb(); };
    openModal('confirm-modal');
  }

  // ── Navigation ────────────────────────────────────────────────────────────
  function navigate(page) {
    currentPage = page;
    document.querySelectorAll('.nav-link').forEach(l => {
      l.classList.toggle('active', l.dataset.page === page);
    });
    // Close mobile menu
    if (mobileMenuOpen) toggleMobileMenu();
    renderMain();
  }

  function toggleMobileMenu() {
    mobileMenuOpen = !mobileMenuOpen;
    document.querySelector('.sidebar').classList.toggle('mobile-open', mobileMenuOpen);
  }

  // ── Sidebar ───────────────────────────────────────────────────────────────
  function renderSidebar() {
    const nav = [
      { page:'dashboard',   icon:'📊', label:'Dashboard' },
      { page:'transactions',icon:'💳', label:'Transactions' },
      { page:'accounts',    icon:'🏦', label:'Accounts' },
      { page:'budgets',     icon:'🎯', label:'Budgets' },
      { page:'reports',     icon:'📈', label:'Reports' },
    ];
    const nav2 = [
      { page:'categories',  icon:'🏷️', label:'Categories' },
      { page:'recurring',   icon:'🔄', label:'Recurring' },
      { page:'settings',    icon:'⚙️', label:'Settings' },
    ];
    const links = (arr) => arr.map(n =>
      `<div class="nav-link${currentPage===n.page?' active':''}" data-page="${n.page}" onclick="App.navigate('${n.page}')">
        <span class="nav-icon">${n.icon}</span>${n.label}
      </div>`).join('');

    return `
      <div class="sidebar-logo"><span>💰</span>KoinCLICK</div>
      <div class="sidebar-nav">
        <div class="nav-section-title">Main</div>
        ${links(nav)}
        <div class="nav-section-title">Manage</div>
        ${links(nav2)}
      </div>
      <div class="sidebar-footer">KoinCLICK v1.0 &nbsp;·&nbsp; ${new Date().getFullYear()}</div>`;
  }

  // ── Header ────────────────────────────────────────────────────────────────
  function renderHeader() {
    const s = settings();
    const session = (typeof Auth !== 'undefined' && Auth.getSession()) || window._appSession || {};
    const pageTitles = { dashboard:'Dashboard', transactions:'Transactions', accounts:'Accounts',
      budgets:'Budgets', reports:'Reports', categories:'Categories', recurring:'Recurring', settings:'Settings' };
    const overBudget = Store.getBudgets().some(b => {
      const st = Store.getBudgetStatus(b.id, bc()); return st && st.isOverBudget;
    });

    return `
      <button class="icon-btn" id="mobile-menu-btn" onclick="App.toggleMobileMenu()" style="display:none">☰</button>
      <div class="header-title">${pageTitles[currentPage]||'KoinCLICK'}</div>
      <div class="header-actions">
        <div class="search-wrapper">
          <span class="search-icon">🔍</span>
          <input type="text" class="search-input" placeholder="Search transactions…" id="global-search"
            value="${txnFilters.search}" oninput="App.onGlobalSearch(this.value)">
        </div>
        <div style="position:relative">
          <button class="icon-btn" title="Budget alerts" onclick="App.navigate('budgets')">🔔
            ${overBudget?'<span class="notif-dot"></span>':''}
          </button>
        </div>
        <button class="icon-btn" title="Toggle theme" onclick="App.toggleTheme()">
          ${s.theme==='dark'?'☀️':'🌙'}
        </button>
        <button class="btn btn-primary btn-sm" onclick="App.openTxnModal()">＋ Add</button>
        ${session.name ? `
        <div style="position:relative">
          <button onclick="App.toggleDropdown('user-drop')"
            style="display:flex;align-items:center;gap:8px;background:transparent;border:1.5px solid #e2e8f0;border-radius:99px;padding:5px 12px 5px 5px;cursor:pointer;transition:background .15s"
            title="${session.name}">
            <div style="width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,#3B82F6,#8B5CF6);display:flex;align-items:center;justify-content:center;font-size:.85rem;font-weight:700;color:#fff;flex-shrink:0">${session.avatar||session.name.charAt(0).toUpperCase()}</div>
            <span style="font-size:.82rem;font-weight:600;max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${session.name.split(' ')[0]}</span>
          </button>
          <div id="user-drop" class="dropdown-menu" style="display:none;position:absolute;right:0;top:calc(100% + 6px);background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:var(--shadow);min-width:180px;z-index:200;overflow:hidden">
            <div style="padding:12px 16px 10px;border-bottom:1px solid #f1f5f9">
              <div style="font-size:.82rem;font-weight:700">${session.name}</div>
              <div style="font-size:.75rem;color:#94a3b8">${session.email||''}</div>
            </div>
            <div class="dropdown-item" style="padding:10px 16px;cursor:pointer;font-size:.85rem" onclick="App.navigate('settings')">⚙️ Settings</div>
            <div class="dropdown-item" style="padding:10px 16px;cursor:pointer;font-size:.85rem;color:#EF4444" onclick="App.doLogout()">🚪 Log out</div>
          </div>
        </div>` : ''}
      </div>`;
  }

  // ── Main renderer ──────────────────────────────────────────────────────────
  function renderMain() {
    // Sidebar
    document.getElementById('sidebar').innerHTML = renderSidebar();
    // Header
    document.getElementById('header').innerHTML = renderHeader();

    // Page content
    const container = document.getElementById('page-content');
    container.innerHTML = '';
    switch(currentPage) {
      case 'dashboard':    container.innerHTML = buildDashboard();    scheduleDashboardCharts();  break;
      case 'transactions': container.innerHTML = buildTransactions(); break;
      case 'accounts':     container.innerHTML = buildAccounts();     scheduleAccountCharts();    break;
      case 'budgets':      container.innerHTML = buildBudgets();      break;
      case 'reports':      container.innerHTML = buildReports();      scheduleReportCharts();     break;
      case 'categories':   container.innerHTML = buildCategories();   break;
      case 'recurring':    container.innerHTML = buildRecurring();    break;
      case 'settings':     container.innerHTML = buildSettings();     break;
    }
  }

  function scheduleCharts(fn) { setTimeout(fn, 60); }
  function scheduleDashboardCharts() {
    scheduleCharts(() => {
      const s = settings();
      const year = new Date().getFullYear();
      const monthly = Store.getMonthlyReport(year, bc());
      Charts.renderMonthlyBar('chart-monthly', monthly, bc());
      Charts.renderTrendLine('chart-trend', monthly, bc());
      const now = new Date();
      const start = startOfMonth(now).toISOString().slice(0,10);
      const end   = endOfMonth(now).toISOString().slice(0,10);
      const catData = Store.getCategoryReport(start, end, bc());
      if (catData.length) Charts.renderCategoryDonut('chart-cat', catData, bc());
    });
  }
  function scheduleAccountCharts() {
    scheduleCharts(() => {
      const acctData = Store.getAccounts().map(a => ({
        name: a.name, color: a.color,
        balance: convertCurrency(Store.getAccountBalance(a.id), a.currency, bc()),
      }));
      if (acctData.length) Charts.renderAccountBars('chart-accounts', acctData, bc());
    });
  }
  function scheduleReportCharts() {
    scheduleCharts(() => {
      if (reportTab === 'monthly') {
        const data = Store.getMonthlyReport(reportYear, bc());
        Charts.renderMonthlyBar('chart-report-monthly', data, bc());
      } else if (reportTab === 'trend') {
        const data = Store.getMonthlyReport(reportYear, bc());
        Charts.renderTrendLine('chart-report-trend', data, bc());
      } else if (reportTab === 'category') {
        const end   = `${reportYear}-12-31`;
        const start = `${reportYear}-01-01`;
        const catData = Store.getCategoryReport(start, end, bc());
        if (catData.length) Charts.renderCategoryDonut('chart-report-cat', catData, bc());
      }
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  // DASHBOARD
  // ══════════════════════════════════════════════════════════════════════════
  function buildDashboard() {
    const now   = new Date();
    const start = startOfMonth(now).toISOString().slice(0,10);
    const end   = endOfMonth(now).toISOString().slice(0,10);
    const txns  = Store.getFilteredTransactions({ startDate:start, endDate:end });
    let income = 0, expense = 0;
    txns.forEach(t => {
      const a = Store.getAccountById(t.accountId);
      const v = a ? convertCurrency(t.amount, a.currency, bc()) : t.amount;
      if (t.type==='income')  income  += v;
      if (t.type==='expense') expense += v;
    });
    const total   = Store.getTotalBalance(bc());
    const savings = income > 0 ? ((income - expense) / income * 100) : 0;

    // Budget alerts
    const alerts = Store.getBudgets()
      .map(b => Store.getBudgetStatus(b.id, bc()))
      .filter(s => s && s.isOverBudget);

    // Recent transactions
    const recent = Store.getFilteredTransactions({}).slice(0, 8);

    // Budget overview
    const budgets = Store.getBudgets().map(b => Store.getBudgetStatus(b.id, bc())).filter(Boolean);

    return `
<div class="page-header">
  <div><div class="page-title">Good ${greeting()}, welcome back! 👋</div>
  <div class="page-subtitle">${now.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div></div>
  <button class="btn btn-primary" onclick="App.openTxnModal()">＋ New Transaction</button>
</div>

${alerts.map(s => {
  const cat = Store.getCategoryById(s.budget.categoryId);
  return `<div class="alert alert-danger">⚠️ <strong>${cat?cat.name:'Budget'}</strong> is over budget — spent ${formatCurrency(s.spent,bc())} of ${formatCurrency(s.limit,bc())}</div>`;
}).join('')}

<div class="kpi-grid">
  ${kpiCard('Total Balance', formatCurrency(total, bc()), 'Across all accounts', '💰', '#3B82F6', '#EFF6FF')}
  ${kpiCard('Monthly Income', formatCurrency(income, bc()), MONTH_NAMES[now.getMonth()]+' '+now.getFullYear(), '📥', '#22C55E', '#F0FDF4')}
  ${kpiCard('Monthly Expenses', formatCurrency(expense, bc()), MONTH_NAMES[now.getMonth()]+' '+now.getFullYear(), '📤', '#EF4444', '#FEF2F2')}
  ${kpiCard('Savings Rate', savings.toFixed(1)+'%', income>0?'of monthly income':'No income recorded', '🐷', '#8B5CF6', '#F5F3FF')}
</div>

<div class="chart-grid">
  <div class="card">
    <div class="card-header"><span class="card-title">Income vs Expenses — ${now.getFullYear()}</span></div>
    <div class="card-body"><div class="chart-container chart-h-240"><canvas id="chart-monthly"></canvas></div></div>
  </div>
  <div class="card">
    <div class="card-header"><span class="card-title">Balance Trend — ${now.getFullYear()}</span></div>
    <div class="card-body"><div class="chart-container chart-h-240"><canvas id="chart-trend"></canvas></div></div>
  </div>
</div>

<div class="chart-grid">
  <div class="card">
    <div class="card-header"><span class="card-title">Spending by Category — ${MONTH_NAMES[now.getMonth()]}</span></div>
    <div class="card-body">
      ${Store.getCategoryReport(start,end,bc()).length
        ? `<div class="chart-container chart-h-240"><canvas id="chart-cat"></canvas></div>`
        : `<div class="empty-state"><div class="empty-icon">🍩</div><p>No expenses this month</p></div>`}
    </div>
  </div>
  <div class="card">
    <div class="card-header"><span class="card-title">Recent Transactions</span>
      <button class="btn btn-ghost btn-sm" onclick="App.navigate('transactions')">View all →</button></div>
    <div class="card-body" style="padding-top:8px">
      ${recent.length ? recent.map(t => recentTxnRow(t)).join('') : '<div class="empty-state"><div class="empty-icon">💸</div><p>No transactions yet</p></div>'}
    </div>
  </div>
</div>

${budgets.length ? `
<div class="card mb-20">
  <div class="card-header"><span class="card-title">Budget Overview</span>
    <button class="btn btn-ghost btn-sm" onclick="App.navigate('budgets')">Manage →</button></div>
  <div class="card-body">
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px">
      ${budgets.map(s => budgetMiniCard(s)).join('')}
    </div>
  </div>
</div>` : ''}`;
  }

  function kpiCard(label, value, sub, icon, color, bg) {
    return `<div class="card kpi-card" style="background:${bg};border-color:${color}22">
      <div class="kpi-label" style="color:${color}">${label}</div>
      <div class="kpi-value" style="color:${color}">${value}</div>
      <div class="kpi-sub" style="color:${color}">${sub}</div>
      <div class="kpi-icon">${icon}</div>
    </div>`;
  }

  function greeting() {
    const h = new Date().getHours();
    return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
  }

  function recentTxnRow(t) {
    const cat = Store.getCategoryById(t.categoryId);
    return `<div class="flex-between" style="padding:9px 0;border-bottom:1px solid #f1f5f9;cursor:pointer" onclick="App.openTxnModal('${t.id}')">
      <div class="flex-center gap-8" style="gap:10px">
        <div style="width:36px;height:36px;border-radius:9px;background:${cat?cat.color+'22':'#f1f5f9'};display:flex;align-items:center;justify-content:center;font-size:1.2rem;flex-shrink:0">${cat?cat.icon:'💰'}</div>
        <div><div style="font-size:.875rem;font-weight:600">${t.description}</div>
          <div class="sub-text">${formatDate(t.date)} · ${acctLabel(t.accountId)}</div></div>
      </div>
      <div class="${amountClass(t.type)} fw-700">${amountSign(t.type)} ${formatCurrency(t.amount, t.currency)}</div>
    </div>`;
  }

  function budgetMiniCard(s) {
    const cat  = Store.getCategoryById(s.budget.categoryId);
    const pct  = s.percentage;
    const fill = pct >= 100 ? 'danger' : pct >= (s.budget.alertThreshold||80) ? 'warn' : 'ok';
    return `<div>
      <div class="flex-between mb-8">
        <span class="flex-center" style="gap:6px;font-size:.875rem;font-weight:600">${cat?cat.icon:''} ${cat?cat.name:'Budget'}</span>
        <span class="sub-text">${formatCurrency(s.spent,bc())} / ${formatCurrency(s.limit,bc())}</span>
      </div>
      <div class="progress-bg"><div class="progress-fill ${fill}" style="width:${pct}%"></div></div>
      ${s.isOverBudget ? `<div class="budget-over-label">⚠ Over by ${formatCurrency(s.spent-s.limit,bc())}</div>` : ''}
    </div>`;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // TRANSACTIONS
  // ══════════════════════════════════════════════════════════════════════════
  function buildTransactions() {
    const cats  = Store.getCategories();
    const accts = Store.getAccounts();
    const txns  = Store.getFilteredTransactions(txnFilters);
    selectedTxnIds = new Set();

    const catOpts = `<option value="">All Categories</option>`
      + cats.map(c => `<option value="${c.id}" ${txnFilters.categoryId===c.id?'selected':''}>${c.icon} ${c.name}</option>`).join('');
    const acctOpts = `<option value="">All Accounts</option>`
      + accts.map(a => `<option value="${a.id}" ${txnFilters.accountId===a.id?'selected':''}>${a.name}</option>`).join('');

    return `
<div class="page-header">
  <div><div class="page-title">Transactions</div>
    <div class="page-subtitle">${txns.length} transaction${txns.length!==1?'s':''} found</div></div>
  <div class="flex-center gap-8">
    <button class="btn btn-outline btn-sm" onclick="App.openImportModal()">📥 Import</button>
    <div style="position:relative">
      <button class="btn btn-outline btn-sm" onclick="App.toggleDropdown('export-drop')">📤 Export ▾</button>
      <div id="export-drop" class="dropdown-menu" style="display:none;position:absolute;right:0;top:100%;margin-top:4px;background:#fff;border:1px solid #e2e8f0;border-radius:10px;box-shadow:var(--shadow);min-width:160px;z-index:200;overflow:hidden">
        <div class="dropdown-item" style="padding:10px 16px;cursor:pointer;font-size:.85rem" onclick="App.exportCSV()">📄 Export CSV</div>
        <div class="dropdown-item" style="padding:10px 16px;cursor:pointer;font-size:.85rem" onclick="App.exportExcel()">📊 Export Excel</div>
        <div class="dropdown-item" style="padding:10px 16px;cursor:pointer;font-size:.85rem" onclick="App.exportPDF()">📑 Export PDF</div>
      </div>
    </div>
    <button class="btn btn-primary btn-sm" onclick="App.openTxnModal()">＋ Add</button>
  </div>
</div>

<!-- Filters -->
<div class="card mb-16">
  <div class="card-body" style="padding:14px 16px">
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end">
      <div style="min-width:130px">
        <div class="form-label">Type</div>
        <select class="select" style="width:100%" onchange="App.setFilter('type',this.value)">
          <option value="all" ${txnFilters.type==='all'?'selected':''}>All Types</option>
          <option value="income"   ${txnFilters.type==='income'?'selected':''}>Income</option>
          <option value="expense"  ${txnFilters.type==='expense'?'selected':''}>Expense</option>
          <option value="transfer" ${txnFilters.type==='transfer'?'selected':''}>Transfer</option>
        </select>
      </div>
      <div style="min-width:180px">
        <div class="form-label">Category</div>
        <select class="select" style="width:100%" onchange="App.setFilter('categoryId',this.value)">${catOpts}</select>
      </div>
      <div style="min-width:160px">
        <div class="form-label">Account</div>
        <select class="select" style="width:100%" onchange="App.setFilter('accountId',this.value)">${acctOpts}</select>
      </div>
      <div>
        <div class="form-label">From</div>
        <input type="date" class="input" style="width:140px" value="${txnFilters.startDate}" onchange="App.setFilter('startDate',this.value)">
      </div>
      <div>
        <div class="form-label">To</div>
        <input type="date" class="input" style="width:140px" value="${txnFilters.endDate}" onchange="App.setFilter('endDate',this.value)">
      </div>
      <button class="btn btn-ghost btn-sm" onclick="App.clearFilters()" style="margin-bottom:0">✕ Clear</button>
    </div>
  </div>
</div>

<!-- Bulk actions -->
<div id="bulk-bar" style="display:none" class="card mb-16">
  <div class="card-body" style="padding:10px 16px;display:flex;align-items:center;gap:12px">
    <span id="bulk-count" class="sub-text"></span>
    <button class="btn btn-danger btn-sm" onclick="App.bulkDelete()">🗑 Delete Selected</button>
    <button class="btn btn-outline btn-sm" onclick="App.bulkExportCSV()">📄 Export Selected</button>
    <button class="btn btn-ghost btn-sm" onclick="App.clearSelection()">✕ Deselect</button>
  </div>
</div>

<!-- Table -->
<div class="card">
  <div class="table-wrapper">
    <table class="table">
      <thead><tr>
        <th class="check-col"><input type="checkbox" id="select-all" onchange="App.toggleSelectAll(this.checked)"></th>
        <th>Date</th><th>Description</th><th>Category</th><th>Account</th>
        <th class="amount-col">Amount</th><th>Type</th><th class="actions-col">Actions</th>
      </tr></thead>
      <tbody>
        ${txns.length ? txns.map(t => txnRow(t)).join('') :
          `<tr><td colspan="8"><div class="empty-state"><div class="empty-icon">🔍</div><p>No transactions match your filters</p></div></td></tr>`}
      </tbody>
    </table>
  </div>
</div>`;
  }

  function txnRow(t) {
    const cat  = Store.getCategoryById(t.categoryId);
    const toAc = t.toAccountId ? Store.getAccountById(t.toAccountId) : null;
    return `<tr id="txn-row-${t.id}">
      <td class="check-col"><input type="checkbox" data-id="${t.id}" onchange="App.toggleTxnSelect('${t.id}',this.checked)" ${selectedTxnIds.has(t.id)?'checked':''}></td>
      <td style="white-space:nowrap;color:#64748b;font-size:.82rem">${formatDate(t.date)}</td>
      <td>
        <div style="font-weight:600;font-size:.875rem">${t.description}</div>
        ${t.notes?`<div class="sub-text">${t.notes.substring(0,40)}${t.notes.length>40?'…':''}</div>`:''}
        ${t.isRecurring?'<span class="pill" style="font-size:.7rem;margin-top:2px">🔄 Recurring</span>':''}
      </td>
      <td>${catBadge(t.categoryId)}</td>
      <td style="font-size:.875rem">${acctLabel(t.accountId)}${toAc?` → ${toAc.name}`:''}</td>
      <td class="amount-col ${amountClass(t.type)}">${amountSign(t.type)} ${formatCurrency(t.amount, t.currency)}
        ${t.currency !== bc() ? `<div class="sub-text" style="font-size:.72rem">${formatCurrency(convertCurrency(t.amount,t.currency,bc()),bc())}</div>` : ''}
      </td>
      <td><span class="badge badge-${t.type}">${t.type}</span></td>
      <td class="actions-col">
        <button class="btn btn-ghost btn-icon btn-sm" title="Edit" onclick="App.openTxnModal('${t.id}')">✏️</button>
        <button class="btn btn-ghost btn-icon btn-sm" title="Delete" onclick="App.deleteTxn('${t.id}')">🗑</button>
      </td>
    </tr>`;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // ACCOUNTS
  // ══════════════════════════════════════════════════════════════════════════
  function buildAccounts() {
    const accts  = Store.getAccounts();
    const total  = Store.getTotalBalance(bc());

    const getTypeIcon = (type) => ACCOUNT_TYPES.find(a=>a.value===type)?.icon || '🏧';

    return `
<div class="page-header">
  <div><div class="page-title">Accounts</div>
    <div class="page-subtitle">Total: <strong>${formatCurrency(total, bc())}</strong></div></div>
  <div class="flex-center gap-8">
    <button class="btn btn-outline btn-sm" onclick="App.openTransferModal()">⇄ Transfer</button>
    <button class="btn btn-primary btn-sm" onclick="App.openAcctModal()">＋ Add Account</button>
  </div>
</div>

<div class="account-grid mb-20">
  ${accts.map(a => {
    const bal = Store.getAccountBalance(a.id);
    const balBase = convertCurrency(bal, a.currency, bc());
    return `<div class="card account-card" onclick="App.viewAccount('${a.id}')">
      <div class="account-accent" style="background:${a.color}"></div>
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <div>
          <div class="account-type-icon">${getTypeIcon(a.type)}</div>
          <div class="account-name">${a.name}</div>
          <div class="account-type-label">${ACCOUNT_TYPES.find(t=>t.value===a.type)?.label||a.type}</div>
          <div class="account-balance" style="color:${bal<0?'#EF4444':a.color}">${formatCurrency(bal, a.currency)}</div>
          ${a.currency !== bc() ? `<div class="account-currency">≈ ${formatCurrency(balBase, bc())}</div>` : ''}
        </div>
        <div style="display:flex;gap:6px">
          <button class="btn btn-ghost btn-icon btn-sm" onclick="event.stopPropagation();App.openAcctModal('${a.id}')" title="Edit">✏️</button>
          <button class="btn btn-ghost btn-icon btn-sm" onclick="event.stopPropagation();App.deleteAcct('${a.id}')" title="Delete">🗑</button>
        </div>
      </div>
    </div>`;
  }).join('')}
  <div class="card account-card" style="border:2px dashed #CBD5E1;background:transparent;display:flex;align-items:center;justify-content:center;cursor:pointer;min-height:140px" onclick="App.openAcctModal()">
    <div style="text-align:center;color:#94a3b8"><div style="font-size:2rem">＋</div><div style="font-size:.85rem;font-weight:600">Add Account</div></div>
  </div>
</div>

<div class="card">
  <div class="card-header"><span class="card-title">Balance Overview</span></div>
  <div class="card-body"><div class="chart-container chart-h-240"><canvas id="chart-accounts"></canvas></div></div>
</div>`;
  }

  function buildAccountDetail(acctId) {
    const acct = Store.getAccountById(acctId);
    if (!acct) return '';
    const txns = Store.getFilteredTransactions({ accountId: acctId }).slice(0, 50);
    const bal  = Store.getAccountBalance(acctId);
    return `
<div class="page-header">
  <button class="btn btn-ghost btn-sm" onclick="App.navigate('accounts')">← Back</button>
  <div style="flex:1;margin-left:12px">
    <div class="page-title">${acct.name}</div>
    <div class="page-subtitle">${ACCOUNT_TYPES.find(t=>t.value===acct.type)?.label||''} · ${acct.currency}</div>
  </div>
  <div class="account-balance" style="color:${acct.color};font-size:1.4rem">${formatCurrency(bal, acct.currency)}</div>
</div>
<div class="card">
  <div class="card-header"><span class="card-title">Recent Transactions</span></div>
  <div class="table-wrapper">
    <table class="table">
      <thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="amount-col">Amount</th><th>Type</th></tr></thead>
      <tbody>${txns.length ? txns.map(t => `<tr>
        <td style="color:#64748b;font-size:.82rem;white-space:nowrap">${formatDate(t.date)}</td>
        <td style="font-weight:600;font-size:.875rem">${t.description}</td>
        <td>${catBadge(t.categoryId)}</td>
        <td class="amount-col ${amountClass(t.type)}">${amountSign(t.type)} ${formatCurrency(t.amount, t.currency)}</td>
        <td><span class="badge badge-${t.type}">${t.type}</span></td>
      </tr>`).join('') : `<tr><td colspan="5"><div class="empty-state"><p>No transactions for this account</p></div></td></tr>`}</tbody>
    </table>
  </div>
</div>`;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // BUDGETS
  // ══════════════════════════════════════════════════════════════════════════
  function buildBudgets() {
    const budgets = Store.getBudgets();
    const statuses = budgets.map(b => Store.getBudgetStatus(b.id, bc())).filter(Boolean);
    const overCount = statuses.filter(s => s.isOverBudget).length;

    return `
<div class="page-header">
  <div><div class="page-title">Budgets</div>
    <div class="page-subtitle">${budgets.length} budget${budgets.length!==1?'s':''} · ${overCount>0?`<span style="color:#EF4444">${overCount} over budget</span>`:'All on track ✅'}</div></div>
  <div class="flex-center gap-8">
    <button class="btn btn-outline btn-sm" onclick="App.exportBudgetPDF()">📑 PDF Report</button>
    <button class="btn btn-primary btn-sm" onclick="App.openBudgetModal()">＋ Add Budget</button>
  </div>
</div>

${overCount > 0 ? `<div class="alert alert-danger">⚠️ ${overCount} budget${overCount>1?'s are':' is'} over the limit this period.</div>` : ''}

${statuses.length ? `
<div class="budget-grid">
  ${statuses.map(s => {
    const cat  = Store.getCategoryById(s.budget.categoryId);
    const pct  = s.percentage;
    const fill = pct>=100?'danger':pct>=(s.budget.alertThreshold||80)?'warn':'ok';
    const col  = pct>=100?'#EF4444':pct>=(s.budget.alertThreshold||80)?'#F59E0B':'#22C55E';
    return `<div class="card budget-card">
      <div class="budget-cat">
        <span class="budget-icon">${cat?cat.icon:'🎯'}</span>
        <div><div class="budget-name">${cat?cat.name:'Budget'}</div>
          <div class="budget-period">${s.budget.period} · Alert at ${s.budget.alertThreshold||80}%</div></div>
        <div style="margin-left:auto;display:flex;gap:6px">
          <button class="btn btn-ghost btn-icon btn-sm" onclick="App.openBudgetModal('${s.budget.id}')" title="Edit">✏️</button>
          <button class="btn btn-ghost btn-icon btn-sm" onclick="App.deleteBudget('${s.budget.id}')" title="Delete">🗑</button>
        </div>
      </div>
      <div class="budget-amounts">
        <span class="budget-spent" style="color:${col}">${formatCurrency(s.spent, bc())}</span>
        <span class="budget-limit">of ${formatCurrency(s.limit, bc())}</span>
      </div>
      <div class="progress-bg"><div class="progress-fill ${fill}" style="width:${pct}%"></div></div>
      <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:.78rem">
        <span style="color:${col};font-weight:600">${pct.toFixed(1)}% used</span>
        <span class="sub-text">${s.isOverBudget?`Over by ${formatCurrency(s.spent-s.limit,bc())}`:`${formatCurrency(s.remaining,bc())} left`}</span>
      </div>
      ${s.isOverBudget?'<div class="budget-over-label">⚠ Over budget!</div>':s.isNearLimit?'<div class="budget-over-label" style="color:#F59E0B">⚡ Near limit</div>':''}
    </div>`;
  }).join('')}
</div>` : `<div class="card"><div class="empty-state"><div class="empty-icon">🎯</div><p>No budgets yet. Add one to start tracking your spending.</p></div></div>`}`;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // CATEGORIES
  // ══════════════════════════════════════════════════════════════════════════
  function buildCategories() {
    const cats   = Store.getCategories();
    const income = cats.filter(c => c.type === 'income');
    const expense= cats.filter(c => c.type === 'expense');

    const catList = (list) => list.map(c => `
      <div class="card" style="padding:12px 16px;display:flex;align-items:center;gap:12px;margin-bottom:8px">
        <div style="width:36px;height:36px;border-radius:9px;background:${c.color}22;display:flex;align-items:center;justify-content:center;font-size:1.2rem;flex-shrink:0">${c.icon}</div>
        <div style="flex:1">
          <div style="font-weight:600;font-size:.875rem">${c.name}</div>
          <div class="sub-text">${c.type}</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px">
          <div class="color-dot" style="background:${c.color}"></div>
          <button class="btn btn-ghost btn-icon btn-sm" onclick="App.openCatModal('${c.id}')" title="Edit">✏️</button>
          ${!c.isCustom?'':`<button class="btn btn-ghost btn-icon btn-sm" onclick="App.deleteCat('${c.id}')" title="Delete">🗑</button>`}
        </div>
      </div>`).join('');

    return `
<div class="page-header">
  <div class="page-title">Categories</div>
  <button class="btn btn-primary btn-sm" onclick="App.openCatModal()">＋ Add Category</button>
</div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px">
  <div>
    <div class="page-subtitle mb-8" style="font-weight:700;margin-bottom:10px">💚 Income (${income.length})</div>
    ${catList(income)}
  </div>
  <div>
    <div class="page-subtitle mb-8" style="font-weight:700;margin-bottom:10px">❤️ Expense (${expense.length})</div>
    ${catList(expense)}
  </div>
</div>`;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // RECURRING
  // ══════════════════════════════════════════════════════════════════════════
  function buildRecurring() {
    const list = Store.getRecurring();
    return `
<div class="page-header">
  <div><div class="page-title">Recurring Transactions</div>
    <div class="page-subtitle">Automatically added on schedule</div></div>
  <button class="btn btn-primary btn-sm" onclick="App.openRecModal()">＋ Add Recurring</button>
</div>

${list.length ? `<div style="display:flex;flex-direction:column;gap:10px">
  ${list.map(r => {
    const cat  = Store.getCategoryById(r.categoryId);
    const freq = RECURRENCE_TYPES.find(f=>f.value===r.frequency)||{label:r.frequency};
    return `<div class="card recurring-card">
      <div class="recurring-icon" style="background:${cat?cat.color+'22':'#f1f5f9'}">${cat?cat.icon:'🔄'}</div>
      <div class="recurring-info">
        <div class="recurring-name">${r.description}</div>
        <div class="recurring-freq">${freq.label} · ${cat?cat.name:''} · ${acctLabel(r.accountId)}</div>
        <div class="recurring-next">Next: ${formatDate(r.nextDueDate)}</div>
      </div>
      <div>
        <div class="recurring-amount ${amountClass(r.type)}">${amountSign(r.type)} ${formatCurrency(r.amount, r.currency)}</div>
        <div style="display:flex;gap:6px;margin-top:6px;justify-content:flex-end">
          <button class="btn btn-ghost btn-icon btn-sm" onclick="App.openRecModal('${r.id}')" title="Edit">✏️</button>
          <button class="btn btn-ghost btn-icon btn-sm" onclick="App.deleteRec('${r.id}')" title="Delete">🗑</button>
        </div>
      </div>
    </div>`;
  }).join('')}
</div>` : `<div class="card"><div class="empty-state"><div class="empty-icon">🔄</div><p>No recurring transactions.<br>Set up automatic entries for rent, salary, subscriptions and more.</p></div></div>`}`;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // REPORTS
  // ══════════════════════════════════════════════════════════════════════════
  function buildReports() {
    const years = getAvailableYears();
    const data  = Store.getMonthlyReport(reportYear, bc());
    const totInc = data.reduce((s,d)=>s+d.income,   0);
    const totExp = data.reduce((s,d)=>s+d.expenses, 0);
    const catData = Store.getCategoryReport(`${reportYear}-01-01`, `${reportYear}-12-31`, bc());

    const yearOpts = years.map(y => `<option value="${y}" ${y===reportYear?'selected':''}>${y}</option>`).join('');

    let tabContent = '';
    if (reportTab === 'monthly') {
      tabContent = `
<div class="card mb-16">
  <div class="card-header"><span class="card-title">Monthly Summary — ${reportYear}</span></div>
  <div class="card-body"><div class="chart-container chart-h-300"><canvas id="chart-report-monthly"></canvas></div></div>
</div>
<div class="card">
  <div class="table-wrapper">
    <table class="table">
      <thead><tr><th>Month</th><th class="amount-col">Income</th><th class="amount-col">Expenses</th><th class="amount-col">Net Balance</th></tr></thead>
      <tbody>
        ${data.map(d=>`<tr>
          <td style="font-weight:600">${d.monthName} ${reportYear}</td>
          <td class="amount-col text-income">${formatCurrency(d.income,bc())}</td>
          <td class="amount-col text-expense">${formatCurrency(d.expenses,bc())}</td>
          <td class="amount-col ${d.net>=0?'text-income':'text-expense'} fw-700">${formatCurrency(d.net,bc())}</td>
        </tr>`).join('')}
      </tbody>
      <tfoot><tr style="font-weight:700;background:#f8fafc">
        <td>TOTAL</td>
        <td class="amount-col text-income">${formatCurrency(totInc,bc())}</td>
        <td class="amount-col text-expense">${formatCurrency(totExp,bc())}</td>
        <td class="amount-col ${totInc-totExp>=0?'text-income':'text-expense'}">${formatCurrency(totInc-totExp,bc())}</td>
      </tr></tfoot>
    </table>
  </div>
</div>`;
    } else if (reportTab === 'trend') {
      tabContent = `<div class="card">
        <div class="card-header"><span class="card-title">Balance Trend — ${reportYear}</span></div>
        <div class="card-body"><div class="chart-container chart-h-360"><canvas id="chart-report-trend"></canvas></div></div>
      </div>`;
    } else if (reportTab === 'category') {
      tabContent = `
<div class="chart-grid">
  <div class="card">
    <div class="card-header"><span class="card-title">Spending by Category — ${reportYear}</span></div>
    <div class="card-body">
      ${catData.length ? `<div class="chart-container chart-h-300"><canvas id="chart-report-cat"></canvas></div>` : `<div class="empty-state"><div class="empty-icon">🍩</div><p>No expenses recorded</p></div>`}
    </div>
  </div>
  <div class="card">
    <div class="card-header"><span class="card-title">Category Breakdown</span></div>
    <div class="table-wrapper" style="max-height:340px;overflow-y:auto">
      <table class="table">
        <thead><tr><th>Category</th><th class="amount-col">Total</th><th class="amount-col">% of Total</th></tr></thead>
        <tbody>${catData.map(c=>`<tr>
          <td><span class="flex-center" style="gap:6px">${c.icon} ${c.name}</span></td>
          <td class="amount-col fw-700">${formatCurrency(c.amount,bc())}</td>
          <td class="amount-col"><div style="display:flex;align-items:center;gap:8px;justify-content:flex-end">
            <span>${c.pct.toFixed(1)}%</span>
            <div style="width:60px"><div class="progress-bg" style="height:6px"><div class="progress-fill ok" style="width:${c.pct}%;background:${c.color}"></div></div></div>
          </div></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>
  </div>
</div>`;
    }

    return `
<div class="page-header">
  <div class="page-title">Reports</div>
  <div class="flex-center gap-8">
    <select class="select" style="width:90px" onchange="App.setReportYear(+this.value)">${yearOpts}</select>
    <button class="btn btn-outline btn-sm" onclick="App.exportMonthlyPDF()">📑 PDF</button>
    <button class="btn btn-outline btn-sm" onclick="App.exportExcel()">📊 Excel</button>
    <button class="btn btn-outline btn-sm" onclick="App.exportCSV()">📄 CSV</button>
  </div>
</div>

<div class="tab-bar">
  <button class="tab-btn ${reportTab==='monthly'?'active':''}" onclick="App.setReportTab('monthly')">Monthly</button>
  <button class="tab-btn ${reportTab==='trend'?'active':''}" onclick="App.setReportTab('trend')">Trend</button>
  <button class="tab-btn ${reportTab==='category'?'active':''}" onclick="App.setReportTab('category')">By Category</button>
</div>

${tabContent}`;
  }

  function getAvailableYears() {
    const txns = Store.getTransactions();
    const years = new Set(txns.map(t => t.date.slice(0,4)));
    const cur   = String(new Date().getFullYear());
    years.add(cur);
    return [...years].map(Number).sort((a,b) => b-a);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // SETTINGS
  // ══════════════════════════════════════════════════════════════════════════
  function buildSettings() {
    const s = settings();
    const txnCount = Store.getTransactions().length;
    return `
<div class="page-header"><div class="page-title">Settings</div></div>

<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;max-width:860px">
  <!-- General -->
  <div class="card">
    <div class="card-header"><span class="card-title">General</span></div>
    <div class="card-body">
      <div class="form-group">
        <div class="form-label">Base Currency</div>
        ${currencySelect('base-currency-sel', s.baseCurrency)}
        <div class="sub-text mt-8">All reports and totals shown in this currency</div>
      </div>
      <button class="btn btn-primary btn-sm" onclick="App.saveBaseCurrency()">Save Currency</button>
    </div>
  </div>

  <!-- Appearance -->
  <div class="card">
    <div class="card-header"><span class="card-title">Appearance</span></div>
    <div class="card-body">
      <div class="form-group">
        <div class="form-label">Theme</div>
        <div style="display:flex;gap:10px">
          ${['light','dark'].map(t=>`<button class="btn ${s.theme===t?'btn-primary':'btn-outline'}" onclick="App.setTheme('${t}')" style="flex:1">
            ${t==='light'?'☀️ Light':'🌙 Dark'}
          </button>`).join('')}
        </div>
      </div>
    </div>
  </div>

  <!-- Data Management -->
  <div class="card">
    <div class="card-header"><span class="card-title">Data Management</span></div>
    <div class="card-body">
      <div class="sub-text mb-16">${txnCount} transactions stored locally in your browser.</div>
      <div style="display:flex;flex-direction:column;gap:10px">
        <button class="btn btn-outline" onclick="App.exportExcel()">📊 Export All Data (Excel)</button>
        <button class="btn btn-outline" onclick="App.exportCSV()">📄 Export All Data (CSV)</button>
        <button class="btn btn-outline" onclick="App.openImportModal()">📥 Import Transactions</button>
        <hr class="divider">
        <button class="btn btn-danger" onclick="App.resetData()">🗑 Reset All Data</button>
      </div>
    </div>
  </div>

  <!-- About -->
  <div class="card">
    <div class="card-header"><span class="card-title">About</span></div>
    <div class="card-body">
      <div style="font-size:.875rem;line-height:1.8;color:#64748b">
        <div>💰 <strong style="color:#1e293b">KoinCLICK v1.0</strong></div>
        <div>🌍 27 currencies supported</div>
        <div>📊 Excel &amp; PDF export</div>
        <div>🔒 All data stored locally</div>
        <div>🔄 Recurring transactions</div>
        <div>🎯 Budget tracking</div>
        <div style="margin-top:10px;font-size:.78rem">Data is saved in your browser's localStorage.<br>Export regularly to keep backups.</div>
      </div>
    </div>
  </div>
</div>`;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // MODALS
  // ══════════════════════════════════════════════════════════════════════════

  // ── Transaction Modal ─────────────────────────────────────────────────────
  function openTxnModal(txnId) {
    const txn  = txnId ? Store.getTransactionById(txnId) : null;
    const cats = Store.getCategories();
    const accts= Store.getAccounts();
    const s    = settings();
    const type = txn ? txn.type : 'expense';

    const catOpts = (filterType) => cats
      .filter(c => c.type === filterType || c.type === 'transfer')
      .map(c => `<option value="${c.id}" ${txn&&txn.categoryId===c.id?'selected':''}>${c.icon} ${c.name}</option>`)
      .join('');
    const allCatOpts = cats.map(c => `<option value="${c.id}" ${txn&&txn.categoryId===c.id?'selected':''}>${c.icon} ${c.name}</option>`).join('');
    const acctOpts = accts.map(a => `<option value="${a.id}" ${txn&&txn.accountId===a.id?'selected':''}>${a.name} (${a.currency})</option>`).join('');
    const toAcctOpts = `<option value="">Select account…</option>`
      + accts.map(a => `<option value="${a.id}" ${txn&&txn.toAccountId===a.id?'selected':''}>${a.name} (${a.currency})</option>`).join('');

    $('modal-txn').innerHTML = `
<div class="modal-bg" id="txn-modal-bg">
  <div class="modal-box">
    <div class="modal-header">
      <h3 class="modal-title">${txn?'Edit':'New'} Transaction</h3>
      <button class="modal-close" onclick="App.closeModal('txn-modal-bg')">✕</button>
    </div>
    <div class="modal-body">
      <div class="type-toggle">
        <button class="type-btn expense${type==='expense'?' active':''}" onclick="App.switchTxnType('expense',this)">📤 Expense</button>
        <button class="type-btn income${type==='income'?' active':''}" onclick="App.switchTxnType('income',this)">📥 Income</button>
        <button class="type-btn transfer${type==='transfer'?' active':''}" onclick="App.switchTxnType('transfer',this)">⇄ Transfer</button>
      </div>
      <input type="hidden" id="txn-id" value="${txnId||''}">
      <input type="hidden" id="txn-type" value="${type}">
      <div class="form-group">
        <div class="form-label">Description *</div>
        <input type="text" class="input" id="txn-desc" placeholder="e.g. Grocery shopping" value="${txn?txn.description:''}">
      </div>
      <div class="form-row">
        <div class="form-group mb-0">
          <div class="form-label">Amount *</div>
          <input type="number" class="input" id="txn-amount" placeholder="0.00" min="0" step="0.01" value="${txn?txn.amount:''}">
        </div>
        <div class="form-group mb-0">
          <div class="form-label">Currency</div>
          ${currencySelect('txn-currency', txn?txn.currency:s.baseCurrency)}
        </div>
      </div>
      <div class="form-row" style="margin-top:16px">
        <div class="form-group mb-0">
          <div class="form-label">Date *</div>
          <input type="date" class="input" id="txn-date" value="${txn?txn.date:todayStr()}">
        </div>
        <div class="form-group mb-0">
          <div class="form-label">Category</div>
          <select class="select" id="txn-cat">${allCatOpts}</select>
        </div>
      </div>
      <div class="form-row" style="margin-top:16px">
        <div class="form-group mb-0">
          <div class="form-label">Account</div>
          <select class="select" id="txn-acct">${acctOpts}</select>
        </div>
        <div class="form-group mb-0" id="to-acct-group" style="${type==='transfer'?'':'display:none'}">
          <div class="form-label">To Account</div>
          <select class="select" id="txn-to-acct">${toAcctOpts}</select>
        </div>
      </div>
      <div class="form-group" style="margin-top:16px">
        <div class="form-label">Notes</div>
        <textarea class="input" id="txn-notes" rows="2" placeholder="Optional notes…">${txn?txn.notes||'':''}</textarea>
      </div>
      <div class="form-group mb-0">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
          <input type="checkbox" id="txn-recurring" ${txn&&txn.isRecurring?'checked':''}> <span class="form-label mb-0">Recurring transaction</span>
        </label>
      </div>
    </div>
    <div class="modal-footer">
      ${txn?`<button class="btn btn-danger btn-sm" onclick="App.deleteTxn('${txnId}',true)" style="margin-right:auto">Delete</button>`:''}
      <button class="btn btn-outline" onclick="App.closeModal('txn-modal-bg')">Cancel</button>
      <button class="btn btn-primary" onclick="App.saveTxn()">${txn?'Save Changes':'Add Transaction'}</button>
    </div>
  </div>
</div>`;
    openModal('txn-modal-bg');
  }

  function switchTxnType(type, btn) {
    $('txn-type').value = type;
    document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    $('to-acct-group').style.display = type === 'transfer' ? '' : 'none';
  }

  function saveTxn() {
    const id    = $('txn-id').value;
    const type  = $('txn-type').value;
    const desc  = $('txn-desc').value.trim();
    const amount= parseFloat($('txn-amount').value);
    const curr  = $('txn-currency').value;
    const date  = $('txn-date').value;
    const catId = $('txn-cat').value;
    const acctId= $('txn-acct').value;
    const toAId = type==='transfer' ? $('txn-to-acct').value : undefined;
    const notes = $('txn-notes').value.trim();
    const isRec = $('txn-recurring').checked;

    if (!desc) { showToast('Description is required', 'danger'); return; }
    if (!amount || amount <= 0) { showToast('Enter a valid amount', 'danger'); return; }
    if (!date) { showToast('Date is required', 'danger'); return; }

    const txnData = { type, amount, currency: curr, categoryId: catId, accountId: acctId,
      toAccountId: toAId||undefined, description: desc, notes, tags: [], date, isRecurring: isRec };

    if (id) Store.updateTransaction(id, txnData);
    else    Store.addTransaction(txnData);

    closeAllModals();
    showToast(id ? 'Transaction updated' : 'Transaction added');
    renderMain();
  }

  function deleteTxn(id, fromModal) {
    confirmDialog('Delete this transaction?', () => {
      Store.deleteTransaction(id);
      if (fromModal) closeAllModals();
      showToast('Transaction deleted', 'warning');
      renderMain();
    });
  }

  // ── Account Modal ─────────────────────────────────────────────────────────
  function openAcctModal(acctId) {
    const a = acctId ? Store.getAccountById(acctId) : null;
    const colors = ['#3B82F6','#22C55E','#EF4444','#F59E0B','#8B5CF6','#EC4899','#14B8A6','#F97316','#6366F1','#84CC16'];
    const typeOpts = ACCOUNT_TYPES.map(t =>
      `<option value="${t.value}" ${a&&a.type===t.value?'selected':''}>${t.icon} ${t.label}</option>`).join('');

    $('modal-acct').innerHTML = `
<div class="modal-bg" id="acct-modal-bg">
  <div class="modal-box narrow">
    <div class="modal-header">
      <h3 class="modal-title">${a?'Edit':'New'} Account</h3>
      <button class="modal-close" onclick="App.closeModal('acct-modal-bg')">✕</button>
    </div>
    <div class="modal-body">
      <input type="hidden" id="acct-id" value="${acctId||''}">
      <div class="form-group">
        <div class="form-label">Account Name *</div>
        <input type="text" class="input" id="acct-name" value="${a?a.name:''}" placeholder="e.g. Main Bank Account">
      </div>
      <div class="form-row">
        <div class="form-group mb-0">
          <div class="form-label">Type</div>
          <select class="select" id="acct-type">${typeOpts}</select>
        </div>
        <div class="form-group mb-0">
          <div class="form-label">Currency</div>
          ${currencySelect('acct-currency', a?a.currency:settings().baseCurrency)}
        </div>
      </div>
      <div class="form-group mt-16">
        <div class="form-label">Initial Balance</div>
        <input type="number" class="input" id="acct-balance" value="${a?a.initialBalance:0}" step="0.01">
      </div>
      <div class="form-group mb-0">
        <div class="form-label">Color</div>
        <div class="color-swatches" id="acct-colors">
          ${colors.map(c=>`<div class="color-swatch${a&&a.color===c?' selected':(!a&&c==='#3B82F6'?' selected':'')}" style="background:${c}" data-color="${c}" onclick="App.pickAcctColor('${c}')"></div>`).join('')}
        </div>
        <input type="hidden" id="acct-color" value="${a?a.color:'#3B82F6'}">
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-outline" onclick="App.closeModal('acct-modal-bg')">Cancel</button>
      <button class="btn btn-primary" onclick="App.saveAcct()">${a?'Save Changes':'Add Account'}</button>
    </div>
  </div>
</div>`;
    openModal('acct-modal-bg');
  }

  function pickAcctColor(color) {
    $('acct-color').value = color;
    document.querySelectorAll('#acct-colors .color-swatch').forEach(s => {
      s.classList.toggle('selected', s.dataset.color === color);
    });
  }

  function saveAcct() {
    const id   = $('acct-id').value;
    const name = $('acct-name').value.trim();
    if (!name) { showToast('Account name required','danger'); return; }
    const data = {
      name, type: $('acct-type').value, currency: $('acct-currency').value,
      initialBalance: parseFloat($('acct-balance').value)||0, color: $('acct-color').value, isArchived: false
    };
    if (id) Store.updateAccount(id, data);
    else    Store.addAccount(data);
    closeAllModals();
    showToast(id?'Account updated':'Account added');
    renderMain();
  }

  function deleteAcct(id) {
    confirmDialog('Archive this account? All transactions will be kept.', () => {
      Store.deleteAccount(id);
      showToast('Account archived','warning');
      renderMain();
    });
  }

  function viewAccount(id) {
    const container = document.getElementById('page-content');
    container.innerHTML = buildAccountDetail(id);
  }

  // ── Transfer Modal ────────────────────────────────────────────────────────
  function openTransferModal() {
    const accts = Store.getAccounts();
    if (accts.length < 2) { showToast('You need at least 2 accounts to transfer','warning'); return; }
    const acctOpts = accts.map(a=>`<option value="${a.id}">${a.name} (${a.currency})</option>`).join('');
    $('modal-transfer').innerHTML = `
<div class="modal-bg" id="transfer-modal-bg">
  <div class="modal-box narrow">
    <div class="modal-header">
      <h3 class="modal-title">⇄ Transfer Between Accounts</h3>
      <button class="modal-close" onclick="App.closeModal('transfer-modal-bg')">✕</button>
    </div>
    <div class="modal-body">
      <div class="form-group"><div class="form-label">From Account</div><select class="select" id="tr-from">${acctOpts}</select></div>
      <div class="form-group"><div class="form-label">To Account</div><select class="select" id="tr-to">${acctOpts}</select></div>
      <div class="form-row">
        <div class="form-group mb-0"><div class="form-label">Amount</div><input type="number" class="input" id="tr-amount" min="0" step="0.01" placeholder="0.00"></div>
        <div class="form-group mb-0"><div class="form-label">Currency</div>${currencySelect('tr-currency',settings().baseCurrency)}</div>
      </div>
      <div class="form-row mt-16">
        <div class="form-group mb-0"><div class="form-label">Date</div><input type="date" class="input" id="tr-date" value="${todayStr()}"></div>
        <div class="form-group mb-0"><div class="form-label">Notes</div><input type="text" class="input" id="tr-notes" placeholder="Optional"></div>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-outline" onclick="App.closeModal('transfer-modal-bg')">Cancel</button>
      <button class="btn btn-primary" onclick="App.saveTransfer()">Transfer</button>
    </div>
  </div>
</div>`;
    openModal('transfer-modal-bg');
  }

  function saveTransfer() {
    const from = $('tr-from').value;
    const to   = $('tr-to').value;
    const amt  = parseFloat($('tr-amount').value);
    if (from === to) { showToast('Select different accounts','danger'); return; }
    if (!amt || amt <= 0) { showToast('Enter valid amount','danger'); return; }
    Store.addTransaction({
      type: 'transfer', amount: amt, currency: $('tr-currency').value,
      categoryId: 'cat-transfer', accountId: from, toAccountId: to,
      description: `Transfer: ${acctLabel(from)} → ${acctLabel(to)}`,
      notes: $('tr-notes').value, tags: [], date: $('tr-date').value, isRecurring: false
    });
    closeAllModals();
    showToast('Transfer added');
    renderMain();
  }

  // ── Budget Modal ──────────────────────────────────────────────────────────
  function openBudgetModal(budgetId) {
    const b    = budgetId ? Store.getBudgetById(budgetId) : null;
    const cats = Store.getCategories().filter(c => c.type === 'expense');
    const catOpts = cats.map(c => `<option value="${c.id}" ${b&&b.categoryId===c.id?'selected':''}>${c.icon} ${c.name}</option>`).join('');
    const periods = ['monthly','quarterly','yearly'];

    $('modal-budget').innerHTML = `
<div class="modal-bg" id="budget-modal-bg">
  <div class="modal-box narrow">
    <div class="modal-header">
      <h3 class="modal-title">${b?'Edit':'New'} Budget</h3>
      <button class="modal-close" onclick="App.closeModal('budget-modal-bg')">✕</button>
    </div>
    <div class="modal-body">
      <input type="hidden" id="bud-id" value="${budgetId||''}">
      <div class="form-group"><div class="form-label">Category *</div><select class="select" id="bud-cat">${catOpts}</select></div>
      <div class="form-row">
        <div class="form-group mb-0"><div class="form-label">Limit Amount *</div><input type="number" class="input" id="bud-amount" min="0" step="0.01" value="${b?b.amount:''}" placeholder="0.00"></div>
        <div class="form-group mb-0"><div class="form-label">Currency</div>${currencySelect('bud-currency',b?b.currency:settings().baseCurrency)}</div>
      </div>
      <div class="form-row mt-16">
        <div class="form-group mb-0"><div class="form-label">Period</div>
          <select class="select" id="bud-period">${periods.map(p=>`<option value="${p}" ${b&&b.period===p?'selected':''}>${p.charAt(0).toUpperCase()+p.slice(1)}</option>`).join('')}</select>
        </div>
        <div class="form-group mb-0"><div class="form-label">Alert at (%)</div>
          <input type="number" class="input" id="bud-alert" value="${b?b.alertThreshold:80}" min="1" max="100">
        </div>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-outline" onclick="App.closeModal('budget-modal-bg')">Cancel</button>
      <button class="btn btn-primary" onclick="App.saveBudget()">${b?'Save Changes':'Add Budget'}</button>
    </div>
  </div>
</div>`;
    openModal('budget-modal-bg');
  }

  function saveBudget() {
    const id  = $('bud-id').value;
    const amt = parseFloat($('bud-amount').value);
    if (!amt || amt <= 0) { showToast('Enter a valid budget amount','danger'); return; }
    const data = { categoryId:$('bud-cat').value, amount:amt, currency:$('bud-currency').value,
      period:$('bud-period').value, alertThreshold:parseInt($('bud-alert').value)||80 };
    if (id) Store.updateBudget(id, data);
    else    Store.addBudget(data);
    closeAllModals();
    showToast(id?'Budget updated':'Budget added');
    renderMain();
  }

  function deleteBudget(id) {
    confirmDialog('Delete this budget?', () => { Store.deleteBudget(id); showToast('Budget deleted','warning'); renderMain(); });
  }

  // ── Category Modal ────────────────────────────────────────────────────────
  function openCatModal(catId) {
    const c = catId ? Store.getCategoryById(catId) : null;
    const icons = ['🍽️','🚗','🏠','⚡','🛍️','🏥','🎬','📚','💄','✈️','🛡️','📈','💸','💼','💻','📊','🎁','🏘️','💰','🔧','🎮','🎵','🎨','🏋️','🐾','☕','🍕','🛒'];
    const colors = ['#FF6B6B','#4ECDC4','#45B7D1','#FFA500','#A78BFA','#F472B6','#FB923C','#34D399','#F9A8D4','#60A5FA','#22C55E','#3B82F6','#EF4444','#F59E0B','#8B5CF6','#EC4899','#14B8A6'];

    $('modal-cat').innerHTML = `
<div class="modal-bg" id="cat-modal-bg">
  <div class="modal-box narrow">
    <div class="modal-header">
      <h3 class="modal-title">${c?'Edit':'New'} Category</h3>
      <button class="modal-close" onclick="App.closeModal('cat-modal-bg')">✕</button>
    </div>
    <div class="modal-body">
      <input type="hidden" id="cat-id" value="${catId||''}">
      <div class="form-group"><div class="form-label">Name *</div>
        <input type="text" class="input" id="cat-name" value="${c?c.name:''}" placeholder="Category name">
      </div>
      <div class="form-group">
        <div class="form-label">Type</div>
        <select class="select" id="cat-type">
          <option value="expense" ${!c||c.type==='expense'?'selected':''}>Expense</option>
          <option value="income"  ${c&&c.type==='income'?'selected':''}>Income</option>
        </select>
      </div>
      <div class="form-group"><div class="form-label">Icon</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;max-height:100px;overflow-y:auto" id="cat-icons">
          ${icons.map(i=>`<div style="width:32px;height:32px;border-radius:7px;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:1.1rem;border:2px solid ${c&&c.icon===i?'var(--primary)':'transparent'};background:${c&&c.icon===i?'#EFF6FF':'#f8fafc'}" data-icon="${i}" onclick="App.pickCatIcon('${i}')" title="${i}">${i}</div>`).join('')}
        </div>
        <input type="hidden" id="cat-icon" value="${c?c.icon:icons[0]}">
      </div>
      <div class="form-group mb-0"><div class="form-label">Color</div>
        <div class="color-swatches" id="cat-colors">
          ${colors.map(cl=>`<div class="color-swatch${c&&c.color===cl?' selected':''}" style="background:${cl}" data-color="${cl}" onclick="App.pickCatColor('${cl}')"></div>`).join('')}
        </div>
        <input type="hidden" id="cat-color" value="${c?c.color:colors[0]}">
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-outline" onclick="App.closeModal('cat-modal-bg')">Cancel</button>
      <button class="btn btn-primary" onclick="App.saveCat()">${c?'Save Changes':'Add Category'}</button>
    </div>
  </div>
</div>`;
    openModal('cat-modal-bg');
  }

  function pickCatIcon(icon) {
    $('cat-icon').value = icon;
    document.querySelectorAll('#cat-icons div[data-icon]').forEach(d => {
      const sel = d.dataset.icon === icon;
      d.style.borderColor = sel ? 'var(--primary)' : 'transparent';
      d.style.background  = sel ? '#EFF6FF' : '#f8fafc';
    });
  }

  function pickCatColor(color) {
    $('cat-color').value = color;
    document.querySelectorAll('#cat-colors .color-swatch').forEach(s =>
      s.classList.toggle('selected', s.dataset.color === color));
  }

  function saveCat() {
    const id   = $('cat-id').value;
    const name = $('cat-name').value.trim();
    if (!name) { showToast('Category name required','danger'); return; }
    const data = { name, type:$('cat-type').value, icon:$('cat-icon').value, color:$('cat-color').value };
    if (id) Store.updateCategory(id, data);
    else    Store.addCategory(data);
    closeAllModals();
    showToast(id?'Category updated':'Category added');
    renderMain();
  }

  function deleteCat(id) {
    confirmDialog('Delete this category?', () => { Store.deleteCategory(id); showToast('Category deleted','warning'); renderMain(); });
  }

  // ── Recurring Modal ───────────────────────────────────────────────────────
  function openRecModal(recId) {
    const r    = recId ? Store.getRecurring().find(x=>x.id===recId) : null;
    const cats = Store.getCategories();
    const accts= Store.getAccounts();
    const type = r ? r.type : 'expense';
    const allCatOpts = cats.map(c => `<option value="${c.id}" ${r&&r.categoryId===c.id?'selected':''}>${c.icon} ${c.name}</option>`).join('');
    const acctOpts   = accts.map(a => `<option value="${a.id}" ${r&&r.accountId===a.id?'selected':''}>${a.name}</option>`).join('');
    const freqOpts   = RECURRENCE_TYPES.map(f => `<option value="${f.value}" ${r&&r.frequency===f.value?'selected':''}>${f.label}</option>`).join('');

    $('modal-rec').innerHTML = `
<div class="modal-bg" id="rec-modal-bg">
  <div class="modal-box">
    <div class="modal-header">
      <h3 class="modal-title">${r?'Edit':'New'} Recurring Transaction</h3>
      <button class="modal-close" onclick="App.closeModal('rec-modal-bg')">✕</button>
    </div>
    <div class="modal-body">
      <input type="hidden" id="rec-id" value="${recId||''}">
      <div class="type-toggle">
        <button class="type-btn expense${type==='expense'?' active':''}" onclick="App.switchRecType('expense',this)">📤 Expense</button>
        <button class="type-btn income${type==='income'?' active':''}" onclick="App.switchRecType('income',this)">📥 Income</button>
      </div>
      <input type="hidden" id="rec-type" value="${type}">
      <div class="form-group"><div class="form-label">Description *</div>
        <input type="text" class="input" id="rec-desc" value="${r?r.description:''}" placeholder="e.g. Monthly Rent">
      </div>
      <div class="form-row">
        <div class="form-group mb-0"><div class="form-label">Amount *</div>
          <input type="number" class="input" id="rec-amount" value="${r?r.amount:''}" min="0" step="0.01">
        </div>
        <div class="form-group mb-0"><div class="form-label">Currency</div>
          ${currencySelect('rec-currency', r?r.currency:settings().baseCurrency)}
        </div>
      </div>
      <div class="form-row mt-16">
        <div class="form-group mb-0"><div class="form-label">Frequency</div>
          <select class="select" id="rec-freq">${freqOpts}</select>
        </div>
        <div class="form-group mb-0"><div class="form-label">Start Date (first due)</div>
          <input type="date" class="input" id="rec-start" value="${r?r.nextDueDate:todayStr()}">
        </div>
      </div>
      <div class="form-row mt-16">
        <div class="form-group mb-0"><div class="form-label">Category</div>
          <select class="select" id="rec-cat">${allCatOpts}</select>
        </div>
        <div class="form-group mb-0"><div class="form-label">Account</div>
          <select class="select" id="rec-acct">${acctOpts}</select>
        </div>
      </div>
      <div class="form-group mt-16 mb-0"><div class="form-label">Notes</div>
        <input type="text" class="input" id="rec-notes" value="${r?r.notes||'':''}" placeholder="Optional">
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-outline" onclick="App.closeModal('rec-modal-bg')">Cancel</button>
      <button class="btn btn-primary" onclick="App.saveRec()">${r?'Save Changes':'Add Recurring'}</button>
    </div>
  </div>
</div>`;
    openModal('rec-modal-bg');
  }

  function switchRecType(type, btn) {
    $('rec-type').value = type;
    document.querySelectorAll('#rec-modal-bg .type-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }

  function saveRec() {
    const id  = $('rec-id').value;
    const desc= $('rec-desc').value.trim();
    const amt = parseFloat($('rec-amount').value);
    if (!desc) { showToast('Description required','danger'); return; }
    if (!amt || amt <= 0) { showToast('Enter valid amount','danger'); return; }
    const data = {
      type:$('rec-type').value, amount:amt, currency:$('rec-currency').value,
      description:desc, categoryId:$('rec-cat').value, accountId:$('rec-acct').value,
      notes:$('rec-notes').value, tags:[], frequency:$('rec-freq').value,
      nextDueDate:$('rec-start').value
    };
    if (id) Store.updateRecurring(id, data);
    else    Store.addRecurring(data);
    closeAllModals();
    showToast(id?'Recurring updated':'Recurring transaction added');
    renderMain();
  }

  function deleteRec(id) {
    confirmDialog('Remove this recurring transaction?', () => { Store.deleteRecurring(id); showToast('Recurring removed','warning'); renderMain(); });
  }

  // ── Import Modal ──────────────────────────────────────────────────────────
  function openImportModal() {
    importPreviewRows = [];
    $('modal-import').innerHTML = `
<div class="modal-bg" id="import-modal-bg">
  <div class="modal-box wide">
    <div class="modal-header">
      <h3 class="modal-title">📥 Import Transactions</h3>
      <button class="modal-close" onclick="App.closeModal('import-modal-bg')">✕</button>
    </div>
    <div class="modal-body">
      <div class="alert alert-warning mb-16">Supported formats: CSV (.csv) and Excel (.xlsx, .xls). Required columns: <strong>Date, Type, Amount</strong>. Optional: Description, Currency, Category, Account, Notes.</div>
      <div style="border:2px dashed #CBD5E1;border-radius:10px;padding:28px;text-align:center;cursor:pointer;background:#f8fafc" onclick="document.getElementById('import-file').click()" id="drop-zone">
        <div style="font-size:2.5rem">📂</div>
        <div style="font-weight:700;margin:8px 0">Click to select file or drag & drop</div>
        <div class="sub-text">CSV or Excel file</div>
      </div>
      <input type="file" id="import-file" accept=".csv,.xlsx,.xls" style="display:none" onchange="App.handleImportFile(this.files[0])">
      <div id="import-preview" style="margin-top:14px"></div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-outline" onclick="App.closeModal('import-modal-bg')">Cancel</button>
      <button class="btn btn-primary" id="import-confirm-btn" style="display:none" onclick="App.confirmImport()">Import Transactions</button>
    </div>
  </div>
</div>`;
    openModal('import-modal-bg');

    // Drag & drop
    setTimeout(() => {
      const dz = $('drop-zone');
      if (!dz) return;
      dz.addEventListener('dragover', e => { e.preventDefault(); dz.style.borderColor='var(--primary)'; });
      dz.addEventListener('dragleave', () => { dz.style.borderColor='#CBD5E1'; });
      dz.addEventListener('drop', e => { e.preventDefault(); dz.style.borderColor='#CBD5E1'; handleImportFile(e.dataTransfer.files[0]); });
    }, 100);
  }

  function handleImportFile(file) {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    const def = settings().baseCurrency;
    const handler = ext === 'csv' ? Importer.fromCSVFile(file, def) : Importer.fromExcelFile(file, def);
    handler.then(rows => {
      importPreviewRows = rows;
      renderImportPreview(rows, file.name);
    }).catch(err => showToast('Failed to parse file: ' + err.message, 'danger'));
  }

  function renderImportPreview(rows, filename) {
    const preview = $('import-preview');
    const btn     = $('import-confirm-btn');
    if (!rows.length) { preview.innerHTML = '<div class="alert alert-danger">No valid rows found in file.</div>'; return; }
    const { valid, errors } = Importer.validate(rows);
    preview.innerHTML = `
      <div class="flex-between mb-8">
        <span class="fw-700">Preview: ${filename} — ${rows.length} rows found</span>
        ${!valid ? `<span style="color:#EF4444;font-size:.82rem">${errors.length} error(s)</span>` : '<span style="color:#22C55E;font-size:.82rem">✅ All rows valid</span>'}
      </div>
      ${errors.length ? `<div class="alert alert-warning mb-8">${errors.slice(0,3).join('<br>')}</div>` : ''}
      <div class="import-table-wrap">
        <table class="table import-table">
          <thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Amount</th><th>Currency</th><th>Category</th></tr></thead>
          <tbody>${rows.slice(0,20).map(r => `<tr>
            <td>${r.date}</td>
            <td><span class="badge badge-${r.type}">${r.type}</span></td>
            <td>${r.description}</td>
            <td class="amount-col">${formatCurrency(r.amount, r.currency)}</td>
            <td>${r.currency}</td>
            <td>${Store.getCategoryById(r.categoryId)?.name||r.categoryId}</td>
          </tr>`).join('')}
          ${rows.length > 20 ? `<tr><td colspan="6" style="text-align:center;color:#94a3b8;font-size:.8rem">... and ${rows.length-20} more rows</td></tr>` : ''}
          </tbody>
        </table>
      </div>`;
    btn.style.display = rows.length ? '' : 'none';
    btn.textContent   = `Import ${rows.length} Transaction${rows.length>1?'s':''}`;
  }

  function confirmImport() {
    if (!importPreviewRows.length) return;
    const count = Store.importTransactions(importPreviewRows);
    closeAllModals();
    showToast(`✅ Imported ${count} transactions`);
    renderMain();
  }

  // ── Confirm Modal ─────────────────────────────────────────────────────────
  function buildConfirmModal() {
    return `
<div class="modal-bg" id="confirm-modal">
  <div class="modal-box narrow">
    <div class="modal-header"><h3 class="modal-title">Confirm</h3><button class="modal-close" onclick="App.closeModal('confirm-modal')">✕</button></div>
    <div class="modal-body"><p id="confirm-msg" style="margin:0"></p></div>
    <div class="modal-footer">
      <button class="btn btn-outline" onclick="App.closeModal('confirm-modal')">Cancel</button>
      <button class="btn btn-danger" id="confirm-ok">Confirm</button>
    </div>
  </div>
</div>`;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // ACTIONS
  // ══════════════════════════════════════════════════════════════════════════
  function onGlobalSearch(val) {
    txnFilters.search = val;
    if (currentPage !== 'transactions') navigate('transactions');
    else renderMain();
  }

  function setFilter(key, value) {
    txnFilters[key] = value;
    renderMain();
  }

  function clearFilters() {
    txnFilters = { type:'all', search:'', startDate:'', endDate:'', categoryId:'', accountId:'' };
    renderMain();
  }

  function toggleSelectAll(checked) {
    const txns = Store.getFilteredTransactions(txnFilters);
    selectedTxnIds = checked ? new Set(txns.map(t => t.id)) : new Set();
    document.querySelectorAll('input[data-id]').forEach(cb => cb.checked = checked);
    updateBulkBar();
  }

  function toggleTxnSelect(id, checked) {
    if (checked) selectedTxnIds.add(id);
    else selectedTxnIds.delete(id);
    updateBulkBar();
  }

  function updateBulkBar() {
    const bar = $('bulk-bar');
    const cnt = $('bulk-count');
    if (!bar) return;
    bar.style.display = selectedTxnIds.size > 0 ? '' : 'none';
    if (cnt) cnt.textContent = `${selectedTxnIds.size} selected`;
  }

  function clearSelection() {
    selectedTxnIds = new Set();
    renderMain();
  }

  function bulkDelete() {
    if (!selectedTxnIds.size) return;
    const count = selectedTxnIds.size;
    confirmDialog(`Delete ${count} transaction(s)?`, () => {
      Store.bulkDeleteTransactions([...selectedTxnIds]);
      selectedTxnIds = new Set();
      showToast(`${count} transaction${count!==1?'s':''} deleted`, 'warning');
      renderMain();
    });
  }

  function bulkExportCSV() {
    const ids  = [...selectedTxnIds];
    const txns = Store.getTransactions().filter(t => ids.includes(t.id));
    Exporter.downloadCSV(txns, Store.getCategories(), Store.getAccounts(), 'selected-transactions.csv');
  }

  function exportCSV() {
    Exporter.downloadCSV(Store.getFilteredTransactions(txnFilters), Store.getCategories(), Store.getAccounts(), 'transactions.csv');
    showToast('CSV exported');
  }

  function exportExcel() {
    Exporter.downloadExcel(Store.getFilteredTransactions(txnFilters), Store.getCategories(), Store.getAccounts(), Store.getBudgets(), bc(), 'budget-manager.xlsx');
    showToast('Excel exported');
  }

  function exportPDF() {
    Exporter.downloadPDF(Store.getFilteredTransactions(txnFilters), Store.getCategories(), Store.getAccounts(), bc(), txnFilters, 'transactions.pdf');
    showToast('PDF exported');
  }

  function exportBudgetPDF() {
    Exporter.downloadBudgetPDF(Store.getBudgets(), Store.getCategories(), bc());
    showToast('Budget PDF exported');
  }

  function exportMonthlyPDF() {
    Exporter.downloadMonthlyPDF(reportYear, bc());
    showToast('Annual report exported');
  }

  function setReportTab(tab) {
    reportTab = tab;
    renderMain();
  }

  function setReportYear(year) {
    reportYear = year;
    renderMain();
  }

  function toggleDropdown(id) {
    const d = $(id);
    if (!d) return;
    const isOpen = d.style.display !== 'none';
    // Close all first
    document.querySelectorAll('.dropdown-menu').forEach(m => m.style.display = 'none');
    if (!isOpen) d.style.display = '';
  }

  function toggleTheme() {
    const s = settings();
    setTheme(s.theme === 'dark' ? 'light' : 'dark');
  }

  function setTheme(theme) {
    Store.saveSettings({ theme });
    document.documentElement.classList.toggle('dark', theme === 'dark');
    renderMain();
    Charts.refreshAll(bc());
  }

  function saveBaseCurrency() {
    const curr = $('base-currency-sel').value;
    Store.saveSettings({ baseCurrency: curr });
    showToast('Base currency updated to ' + curr);
    renderMain();
  }

  function resetData() {
    confirmDialog('⚠️ This will delete ALL your data. Are you sure?', () => {
      confirmDialog('This cannot be undone. Confirm deletion of all data?', () => {
        localStorage.clear();
        showToast('All data cleared. Reloading…', 'warning');
        setTimeout(() => location.reload(), 1500);
      });
    });
  }

  function doLogout() {
    confirmDialog('Log out of KoinCLICK?', () => {
      if (typeof Auth !== 'undefined') Auth.logout();
      else window.location.href = 'index.html';
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  // INIT
  // ══════════════════════════════════════════════════════════════════════════
  function init() {
    // Apply saved theme
    const s = settings();
    document.documentElement.classList.toggle('dark', s.theme === 'dark');

    // Process overdue recurring transactions
    Store.processRecurring();

    // Render
    renderMain();

    // Close dropdowns on outside click
    document.addEventListener('click', e => {
      if (!e.target.closest('[onclick*="toggleDropdown"]')) {
        document.querySelectorAll('.dropdown-menu').forEach(m => m.style.display = 'none');
      }
      // Close mobile sidebar on outside click
      if (mobileMenuOpen && !e.target.closest('.sidebar') && !e.target.closest('#mobile-menu-btn')) {
        mobileMenuOpen = false;
        document.querySelector('.sidebar').classList.remove('mobile-open');
      }
    });

    // Close modal on background click
    document.addEventListener('click', e => {
      if (e.target.classList.contains('modal-bg')) closeAllModals();
    });

    // Mobile menu button visibility
    const updateMobileBtn = () => {
      const btn = $('mobile-menu-btn');
      if (btn) btn.style.display = window.innerWidth <= 768 ? '' : 'none';
    };
    updateMobileBtn();
    window.addEventListener('resize', updateMobileBtn);

    // Boot the AI financial assistant
    if (typeof AIChat !== 'undefined') AIChat.init();

    // Keyboard shortcut: Cmd/Ctrl+K toggles the AI chat
    document.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (typeof AIChat !== 'undefined') AIChat.toggle();
      }
    });

    console.log('KoinCLICK initialized ✅');
  }

  function refresh() { renderMain(); }

  // Public API
  return {
    init, refresh, navigate, toggleMobileMenu,
    openTxnModal, switchTxnType, saveTxn, deleteTxn,
    openAcctModal, pickAcctColor, saveAcct, deleteAcct, viewAccount,
    openTransferModal, saveTransfer,
    openBudgetModal, saveBudget, deleteBudget,
    openCatModal, pickCatIcon, pickCatColor, saveCat, deleteCat,
    openRecModal, switchRecType, saveRec, deleteRec,
    openImportModal, handleImportFile, confirmImport,
    closeModal, closeAllModals,
    onGlobalSearch, setFilter, clearFilters,
    toggleSelectAll, toggleTxnSelect, clearSelection, bulkDelete, bulkExportCSV,
    exportCSV, exportExcel, exportPDF, exportBudgetPDF, exportMonthlyPDF,
    setReportTab, setReportYear, toggleDropdown,
    toggleTheme, setTheme, saveBaseCurrency, resetData, doLogout,
    buildConfirmModal,
  };
})();
