// ─── STORE — localStorage-backed state ────────────────────────────────────────
const Store = (() => {
  const KEYS = {
    settings:    'bm_settings_v1',
    accounts:    'bm_accounts_v1',
    categories:  'bm_categories_v1',
    transactions:'bm_transactions_v1',
    budgets:     'bm_budgets_v1',
    recurring:   'bm_recurring_v1',
  };

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  }

  function save(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  // ── Settings ──────────────────────────────────────────────────────────────
  let settings = load(KEYS.settings, {
    theme: 'light',
    baseCurrency: 'USD',
    dateFormat: 'DD MMM YYYY',
  });

  function getSettings()   { return settings; }
  function saveSettings(s) { settings = { ...settings, ...s }; save(KEYS.settings, settings); }

  // ── Categories ────────────────────────────────────────────────────────────
  let categories = load(KEYS.categories, null);
  if (!categories) {
    categories = DEFAULT_CATEGORIES.map(c => ({ ...c }));
    save(KEYS.categories, categories);
  }

  function getCategories() { return categories; }
  function addCategory(cat) {
    const c = { ...cat, id: genId(), isCustom: true };
    categories = [...categories, c];
    save(KEYS.categories, categories);
    return c;
  }
  function updateCategory(id, patch) {
    categories = categories.map(c => c.id === id ? { ...c, ...patch } : c);
    save(KEYS.categories, categories);
  }
  function deleteCategory(id) {
    categories = categories.filter(c => c.id !== id);
    save(KEYS.categories, categories);
  }
  function getCategoryById(id) { return categories.find(c => c.id === id); }

  // ── Accounts ──────────────────────────────────────────────────────────────
  let accounts = load(KEYS.accounts, null);
  if (!accounts) {
    accounts = [
      { id: 'acc-main', name: 'Main Account',  type: 'checking',   currency: 'USD', initialBalance: 0,    color: '#3B82F6', isArchived: false },
      { id: 'acc-cash', name: 'Cash',          type: 'cash',        currency: 'USD', initialBalance: 0,    color: '#22C55E', isArchived: false },
    ];
    save(KEYS.accounts, accounts);
  }

  function getAccounts()          { return accounts.filter(a => !a.isArchived); }
  function getAllAccounts()        { return accounts; }
  function getAccountById(id)     { return accounts.find(a => a.id === id); }
  function addAccount(acct) {
    const a = { ...acct, id: genId() };
    accounts = [...accounts, a];
    save(KEYS.accounts, accounts);
    return a;
  }
  function updateAccount(id, patch) {
    accounts = accounts.map(a => a.id === id ? { ...a, ...patch } : a);
    save(KEYS.accounts, accounts);
  }
  function deleteAccount(id) {
    accounts = accounts.map(a => a.id === id ? { ...a, isArchived: true } : a);
    save(KEYS.accounts, accounts);
  }
  function getAccountBalance(id) {
    const acct = getAccountById(id);
    if (!acct) return 0;
    const txns = transactions.filter(t => !t.deleted && (t.accountId === id || t.toAccountId === id));
    let bal = acct.initialBalance;
    for (const t of txns) {
      if (t.type === 'income' && t.accountId === id) bal += t.amount;
      else if (t.type === 'expense' && t.accountId === id) bal -= t.amount;
      else if (t.type === 'transfer') {
        if (t.accountId === id)   bal -= t.amount;
        if (t.toAccountId === id) {
          const fromAcct = getAccountById(t.accountId);
          const toAcct   = getAccountById(t.toAccountId);
          const converted = fromAcct && toAcct && fromAcct.currency !== toAcct.currency
            ? convertCurrency(t.amount, fromAcct.currency, toAcct.currency)
            : t.amount;
          bal += converted;
        }
      }
    }
    return bal;
  }
  function getTotalBalance(baseCurrency) {
    return getAccounts().reduce((sum, a) => {
      const bal = getAccountBalance(a.id);
      return sum + convertCurrency(bal, a.currency, baseCurrency);
    }, 0);
  }

  // ── Transactions ──────────────────────────────────────────────────────────
  let transactions = load(KEYS.transactions, []);

  function getTransactions()     { return transactions.filter(t => !t.deleted); }
  function getTransactionById(id){ return transactions.find(t => t.id === id); }
  function addTransaction(txn) {
    const t = { ...txn, id: genId(), createdAt: new Date().toISOString() };
    transactions = [t, ...transactions];
    save(KEYS.transactions, transactions);
    return t;
  }
  function updateTransaction(id, patch) {
    transactions = transactions.map(t => t.id === id ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t);
    save(KEYS.transactions, transactions);
  }
  function deleteTransaction(id) {
    transactions = transactions.map(t => t.id === id ? { ...t, deleted: true } : t);
    save(KEYS.transactions, transactions);
  }
  function bulkDeleteTransactions(ids) {
    const idSet = new Set(ids);
    transactions = transactions.map(t => idSet.has(t.id) ? { ...t, deleted: true } : t);
    save(KEYS.transactions, transactions);
  }

  function getFilteredTransactions(filters = {}) {
    let list = getTransactions();
    if (filters.type && filters.type !== 'all')
      list = list.filter(t => t.type === filters.type);
    if (filters.accountId)
      list = list.filter(t => t.accountId === filters.accountId || t.toAccountId === filters.accountId);
    if (filters.categoryId)
      list = list.filter(t => t.categoryId === filters.categoryId);
    if (filters.startDate)
      list = list.filter(t => t.date >= filters.startDate);
    if (filters.endDate)
      list = list.filter(t => t.date <= filters.endDate);
    if (filters.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(t =>
        t.description.toLowerCase().includes(q) ||
        (t.notes || '').toLowerCase().includes(q)
      );
    }
    return list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }

  // ── Budgets ───────────────────────────────────────────────────────────────
  let budgets = load(KEYS.budgets, []);

  function getBudgets()     { return budgets; }
  function getBudgetById(id){ return budgets.find(b => b.id === id); }
  function addBudget(b) {
    const bud = { ...b, id: genId(), createdAt: new Date().toISOString() };
    budgets = [...budgets, bud];
    save(KEYS.budgets, budgets);
    return bud;
  }
  function updateBudget(id, patch) {
    budgets = budgets.map(b => b.id === id ? { ...b, ...patch } : b);
    save(KEYS.budgets, budgets);
  }
  function deleteBudget(id) {
    budgets = budgets.filter(b => b.id !== id);
    save(KEYS.budgets, budgets);
  }

  function getBudgetStatus(budgetId, baseCurrency) {
    const b = getBudgetById(budgetId);
    if (!b) return null;
    const now   = new Date();
    let start, end;
    if (b.period === 'monthly') {
      start = startOfMonth(now).toISOString().slice(0,10);
      end   = endOfMonth(now).toISOString().slice(0,10);
    } else if (b.period === 'quarterly') {
      const qStart = new Date(now.getFullYear(), Math.floor(now.getMonth()/3)*3, 1);
      const qEnd   = new Date(now.getFullYear(), Math.floor(now.getMonth()/3)*3+3, 0);
      start = qStart.toISOString().slice(0,10);
      end   = qEnd.toISOString().slice(0,10);
    } else {
      start = new Date(now.getFullYear(), 0, 1).toISOString().slice(0,10);
      end   = new Date(now.getFullYear(), 11, 31).toISOString().slice(0,10);
    }
    const spent = transactions
      .filter(t => !t.deleted && t.type === 'expense' && t.categoryId === b.categoryId && t.date >= start && t.date <= end)
      .reduce((sum, t) => {
        const acct = getAccountById(t.accountId);
        const amtBase = acct ? convertCurrency(t.amount, acct.currency, baseCurrency) : t.amount;
        return sum + amtBase;
      }, 0);
    const limit = convertCurrency(b.amount, b.currency, baseCurrency);
    const pct   = limit > 0 ? Math.min((spent / limit) * 100, 100) : 0;
    return {
      budget: b, spent, limit,
      remaining: Math.max(limit - spent, 0),
      percentage: pct,
      isOverBudget: spent > limit,
      isNearLimit: pct >= (b.alertThreshold || 80),
    };
  }

  // ── Recurring Transactions ────────────────────────────────────────────────
  let recurring = load(KEYS.recurring, []);

  function getRecurring()     { return recurring.filter(r => r.isActive); }
  function addRecurring(r) {
    const rec = { ...r, id: genId(), isActive: true, createdAt: new Date().toISOString() };
    recurring = [...recurring, rec];
    save(KEYS.recurring, recurring);
    return rec;
  }
  function updateRecurring(id, patch) {
    recurring = recurring.map(r => r.id === id ? { ...r, ...patch } : r);
    save(KEYS.recurring, recurring);
  }
  function deleteRecurring(id) {
    recurring = recurring.map(r => r.id === id ? { ...r, isActive: false } : r);
    save(KEYS.recurring, recurring);
  }

  // Process recurring — auto-create any overdue entries
  function processRecurring() {
    const today = todayStr();
    for (const r of recurring) {
      if (!r.isActive) continue;
      let due = r.nextDueDate;
      let processed = false;
      while (due <= today) {
        if (r.rule && r.rule.endDate && due > r.rule.endDate) { updateRecurring(r.id, { isActive: false }); break; }
        addTransaction({
          type: r.type, amount: r.amount, currency: r.currency,
          categoryId: r.categoryId, accountId: r.accountId, toAccountId: r.toAccountId,
          description: r.description, notes: r.notes, tags: r.tags || [],
          date: due, isRecurring: true, recurringId: r.id,
        });
        due = addNextDueDate({ ...r, nextDueDate: due });
        processed = true;
      }
      if (processed) updateRecurring(r.id, { nextDueDate: due, lastProcessedDate: today });
    }
  }

  // ── Reporting helpers ─────────────────────────────────────────────────────
  function getMonthlyReport(year, baseCurrency) {
    const rows = [];
    for (let m = 0; m < 12; m++) {
      const start = `${year}-${String(m+1).padStart(2,'0')}-01`;
      const end   = new Date(year, m+1, 0).toISOString().slice(0,10);
      const txns  = transactions.filter(t => !t.deleted && t.date >= start && t.date <= end);
      let income = 0, expenses = 0;
      for (const t of txns) {
        const acct = getAccountById(t.accountId);
        const amt  = acct ? convertCurrency(t.amount, acct.currency, baseCurrency) : t.amount;
        if (t.type === 'income')  income   += amt;
        if (t.type === 'expense') expenses += amt;
      }
      rows.push({ month: m, monthName: MONTH_NAMES[m], year, income, expenses, net: income - expenses });
    }
    return rows;
  }

  function getCategoryReport(startDate, endDate, baseCurrency) {
    const txns = transactions.filter(t => !t.deleted && t.type === 'expense' && t.date >= startDate && t.date <= endDate);
    const map  = {};
    let total  = 0;
    for (const t of txns) {
      const acct = getAccountById(t.accountId);
      const amt  = acct ? convertCurrency(t.amount, acct.currency, baseCurrency) : t.amount;
      if (!map[t.categoryId]) map[t.categoryId] = 0;
      map[t.categoryId] += amt;
      total += amt;
    }
    return Object.entries(map).map(([catId, amt]) => {
      const cat = getCategoryById(catId) || { name: 'Unknown', color: '#999', icon: '?' };
      return { categoryId: catId, name: cat.name, color: cat.color, icon: cat.icon, amount: amt, pct: total > 0 ? (amt/total)*100 : 0 };
    }).sort((a,b) => b.amount - a.amount);
  }

  // ── Import ────────────────────────────────────────────────────────────────
  function importTransactions(rows) {
    let count = 0;
    for (const r of rows) {
      if (!r.date || !r.amount || !r.type) continue;
      addTransaction({
        type: r.type || 'expense',
        amount: parseFloat(r.amount) || 0,
        currency: r.currency || settings.baseCurrency,
        categoryId: r.categoryId || 'cat-other-exp',
        accountId: r.accountId || (accounts[0] && accounts[0].id) || '',
        description: r.description || 'Imported',
        notes: r.notes || '',
        tags: [],
        date: r.date,
        isRecurring: false,
      });
      count++;
    }
    return count;
  }

  return {
    getSettings, saveSettings,
    getCategories, addCategory, updateCategory, deleteCategory, getCategoryById,
    getAccounts, getAllAccounts, getAccountById, addAccount, updateAccount, deleteAccount,
    getAccountBalance, getTotalBalance,
    getTransactions, getTransactionById, addTransaction, updateTransaction, deleteTransaction,
    bulkDeleteTransactions, getFilteredTransactions,
    getBudgets, getBudgetById, addBudget, updateBudget, deleteBudget, getBudgetStatus,
    getRecurring, addRecurring, updateRecurring, deleteRecurring, processRecurring,
    getMonthlyReport, getCategoryReport,
    importTransactions,
  };
})();
