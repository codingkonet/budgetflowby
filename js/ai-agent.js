/**
 * AI Financial Assistant — KoinCLICK
 * ---------------------------------------------------------------
 * A 100% in-browser conversational agent that reasons over the
 * user's budget data (Store) and returns answers, forecasts,
 * recommendations and actions. No network calls — privacy stays
 * intact.
 *
 * Architecture
 *   User message → Intent router → Tool handlers → Response builder
 *
 *   Tools available to the agent:
 *     queryFinances   — totals / averages / filtered sums
 *     categorySummary — top categories in a period
 *     forecast        — project next month from history
 *     detectAnomalies — spending spikes
 *     recommend       — actionable recommendations
 *     suggestBudget   — propose a budget for a category
 *     categorizeTxn   — guess category from description
 *     createTxn       — add income/expense through chat
 *     healthScore     — overall budget health
 */
const AIAgent = (() => {

  // ============ UTILITIES ============

  const bc = () => Store.getSettings().baseCurrency;

  function fmt(amount) {
    try { return formatCurrency(amount, bc()); }
    catch { return amount.toFixed(2); }
  }

  function pct(n) { return (n * 100).toFixed(1) + '%'; }

  function monthKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function startOfMonthsAgo(n) {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth() - n, 1);
  }

  // ============ NLU — period + category extraction ============

  const PERIOD_PATTERNS = [
    { rx: /\b(this\s+month|current\s+month)\b/i, months: 0, label: 'this month' },
    { rx: /\b(last\s+month|previous\s+month)\b/i, months: 1, label: 'last month', single: true },
    { rx: /\b(this\s+year|current\s+year|ytd|year\s+to\s+date)\b/i, months: 'ytd', label: 'this year' },
    { rx: /\b(last\s+year|previous\s+year)\b/i, months: 'last-year', label: 'last year' },
    { rx: /\blast\s+(\d+)\s+months?\b/i, label: 'last N months' },
    { rx: /\blast\s+(\d+)\s+weeks?\b/i, label: 'last N weeks' },
    { rx: /\blast\s+(\d+)\s+days?\b/i, label: 'last N days' },
    { rx: /\b(today)\b/i, days: 0, label: 'today' },
    { rx: /\b(yesterday)\b/i, days: 1, label: 'yesterday', single: true },
    { rx: /\b(this\s+week)\b/i, days: 7, label: 'this week' },
  ];

  function extractPeriod(text) {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);

    for (const p of PERIOD_PATTERNS) {
      const m = text.match(p.rx);
      if (!m) continue;

      if (p.months === 0) {
        const s = new Date(now.getFullYear(), now.getMonth(), 1);
        return { start: s.toISOString().slice(0, 10), end: today, label: p.label };
      }
      if (p.single && p.months === 1) {
        const s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const e = new Date(now.getFullYear(), now.getMonth(), 0);
        return { start: s.toISOString().slice(0, 10), end: e.toISOString().slice(0, 10), label: p.label };
      }
      if (p.months === 'ytd') {
        return { start: now.getFullYear() + '-01-01', end: today, label: p.label };
      }
      if (p.months === 'last-year') {
        const y = now.getFullYear() - 1;
        return { start: y + '-01-01', end: y + '-12-31', label: p.label };
      }
      if (/last\s+(\d+)\s+months?/i.test(p.rx.source) && m[1]) {
        const n = parseInt(m[1], 10);
        const s = new Date(now.getFullYear(), now.getMonth() - n + 1, 1);
        return { start: s.toISOString().slice(0, 10), end: today, label: `last ${n} months` };
      }
      if (/last\s+(\d+)\s+weeks?/i.test(p.rx.source) && m[1]) {
        const n = parseInt(m[1], 10);
        const s = new Date(now); s.setDate(now.getDate() - n * 7);
        return { start: s.toISOString().slice(0, 10), end: today, label: `last ${n} weeks` };
      }
      if (/last\s+(\d+)\s+days?/i.test(p.rx.source) && m[1]) {
        const n = parseInt(m[1], 10);
        const s = new Date(now); s.setDate(now.getDate() - n);
        return { start: s.toISOString().slice(0, 10), end: today, label: `last ${n} days` };
      }
      if (p.days === 0) return { start: today, end: today, label: p.label };
      if (p.single && p.days === 1) {
        const y = new Date(now); y.setDate(now.getDate() - 1);
        const s = y.toISOString().slice(0, 10);
        return { start: s, end: s, label: p.label };
      }
      if (p.days === 7) {
        const s = new Date(now); s.setDate(now.getDate() - now.getDay());
        return { start: s.toISOString().slice(0, 10), end: today, label: p.label };
      }
    }

    // Default: current month
    const s = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: s.toISOString().slice(0, 10), end: today, label: 'this month', implicit: true };
  }

  function extractCategory(text) {
    const cats = Store.getCategories();
    const lower = text.toLowerCase();
    // longest match first so "food & dining" beats "food"
    const sorted = [...cats].sort((a, b) => b.name.length - a.name.length);
    for (const c of sorted) {
      if (lower.includes(c.name.toLowerCase())) return c;
    }
    // Keyword aliases
    const aliases = {
      'cat-food':      ['food', 'eat', 'eating', 'restaurant', 'dining', 'groceries', 'grocery', 'lunch', 'dinner', 'breakfast', 'coffee', 'cafe', 'snack', 'pizza', 'burger'],
      'cat-transport': ['transport', 'transit', 'uber', 'taxi', 'gas', 'fuel', 'bus', 'train', 'metro', 'car'],
      'cat-housing':   ['rent', 'mortgage', 'housing', 'home', 'apartment'],
      'cat-utilities': ['utility', 'utilities', 'electric', 'water', 'internet', 'wifi', 'phone', 'gas bill'],
      'cat-shopping':  ['shopping', 'clothes', 'clothing', 'amazon', 'store'],
      'cat-health':    ['health', 'medical', 'doctor', 'pharmacy', 'hospital', 'dentist'],
      'cat-entertain': ['entertainment', 'movie', 'netflix', 'spotify', 'game', 'concert'],
      'cat-education': ['education', 'school', 'course', 'book', 'tuition'],
      'cat-travel':    ['travel', 'trip', 'flight', 'hotel', 'vacation'],
      'cat-salary':    ['salary', 'paycheck', 'wage', 'pay'],
      'cat-freelance': ['freelance', 'contract', 'gig'],
    };
    for (const [id, words] of Object.entries(aliases)) {
      if (words.some(w => new RegExp('\\b' + w + '\\b', 'i').test(text))) {
        const c = Store.getCategoryById(id);
        if (c) return c;
      }
    }
    return null;
  }

  function extractAmount(text) {
    const m = text.match(/(?:\$|€|£|¥|USD|EUR|GBP)?\s*(\d+(?:[\.,]\d+)?)\s*(?:\$|€|£|¥|USD|EUR|GBP|dollars?|euros?|pounds?)?/i);
    if (!m) return null;
    return parseFloat(m[1].replace(',', '.'));
  }

  // ============ TOOLS ============

  /**
   * Sum transactions matching filters.
   */
  function queryFinances({ type, categoryId, start, end }) {
    const txns = Store.getTransactions();
    const baseCur = bc();
    let total = 0, count = 0;
    const matches = [];
    for (const t of txns) {
      if (type && t.type !== type) continue;
      if (categoryId && t.categoryId !== categoryId) continue;
      if (start && t.date < start) continue;
      if (end && t.date > end) continue;
      const acct = Store.getAccountById(t.accountId);
      const amt = acct ? convertCurrency(t.amount, acct.currency, baseCur) : t.amount;
      total += amt;
      count += 1;
      matches.push({ t, amt });
    }
    return { total, count, avg: count ? total / count : 0, matches };
  }

  /**
   * Top-N expense categories for a period.
   */
  function categorySummary(start, end, limit = 5) {
    const report = Store.getCategoryReport(start, end, bc());
    return report.slice(0, limit);
  }

  /**
   * Project next month's expenses using weighted moving average
   * of the last 6 months (more recent = more weight).
   */
  function forecast() {
    const trend = Insights.getMonthlyTrend(6);
    const months = Object.entries(trend).sort(([a], [b]) => a.localeCompare(b));
    const weights = [1, 1.2, 1.4, 1.6, 1.8, 2.0];
    let wSumExp = 0, wSumInc = 0, wTotal = 0;
    months.forEach(([, v], i) => {
      const w = weights[i] || 1;
      wSumExp += v.expense * w;
      wSumInc += v.income * w;
      wTotal  += w;
    });
    const projectedExpense = wTotal ? wSumExp / wTotal : 0;
    const projectedIncome  = wTotal ? wSumInc / wTotal : 0;

    // Confidence = 1 - coefficient of variation of last 6 months expense
    const expenses = months.map(([, v]) => v.expense).filter(x => x > 0);
    let confidence = 0.5;
    if (expenses.length >= 3) {
      const mean = expenses.reduce((a, b) => a + b) / expenses.length;
      const sd = Math.sqrt(expenses.reduce((s, x) => s + (x - mean) ** 2, 0) / expenses.length);
      const cv = mean > 0 ? sd / mean : 1;
      confidence = Math.max(0.2, Math.min(0.95, 1 - cv));
    }
    return {
      projectedExpense,
      projectedIncome,
      projectedNet: projectedIncome - projectedExpense,
      confidence,
      monthsAnalyzed: months.length,
    };
  }

  /**
   * Suggest a reasonable monthly budget for a category based on
   * the median of the last 3 months of spending, with a 10% buffer.
   */
  function suggestBudget(categoryId) {
    const cat = Store.getCategoryById(categoryId);
    if (!cat) return null;
    const txns = Store.getTransactions().filter(t =>
      t.type === 'expense' && t.categoryId === categoryId
    );
    if (txns.length === 0) return { category: cat, suggestion: 0, reason: 'no history' };

    const byMonth = {};
    txns.forEach(t => {
      const k = t.date.slice(0, 7);
      const acct = Store.getAccountById(t.accountId);
      const amt = acct ? convertCurrency(t.amount, acct.currency, bc()) : t.amount;
      byMonth[k] = (byMonth[k] || 0) + amt;
    });
    const months = Object.values(byMonth);
    months.sort((a, b) => a - b);
    const median = months[Math.floor(months.length / 2)] || 0;
    const suggestion = Math.round(median * 1.1); // 10% headroom
    return {
      category: cat,
      suggestion,
      monthsAnalyzed: months.length,
      median,
      reason: `based on median of last ${months.length} months + 10% buffer`,
    };
  }

  /**
   * Guess a category for a free-text description using keyword scoring.
   */
  function categorizeTxn(description) {
    const cat = extractCategory(description);
    if (cat) return { category: cat, confidence: 0.85 };

    // Fallback — look at past transactions with similar descriptions
    const txns = Store.getTransactions().filter(t => t.type === 'expense');
    const descLower = description.toLowerCase();
    const words = descLower.split(/\s+/).filter(w => w.length > 2);
    const scores = {};
    for (const t of txns) {
      const tDesc = (t.description || '').toLowerCase();
      const overlap = words.filter(w => tDesc.includes(w)).length;
      if (overlap > 0) scores[t.categoryId] = (scores[t.categoryId] || 0) + overlap;
    }
    const best = Object.entries(scores).sort(([, a], [, b]) => b - a)[0];
    if (best) {
      const c = Store.getCategoryById(best[0]);
      return { category: c, confidence: Math.min(0.8, 0.4 + best[1] * 0.1) };
    }
    return { category: Store.getCategoryById('cat-other-exp'), confidence: 0.2 };
  }

  // ============ INTENT ROUTER ============

  // Order matters — first match wins. Put more specific intents first.
  const INTENTS = [
    { name: 'greet',       rx: /^(hi|hello|hey|yo|good\s+(morning|afternoon|evening))\b/i },
    { name: 'help',        rx: /^(help|what\s+can\s+you\s+do|commands?|menu)\b/i },
    { name: 'addTxn',      rx: /\b(add|log|record|create)\s+(a\s+)?(expense|income|transaction)\b/i },
    { name: 'categorize',  rx: /\bcategori[sz]e\b|\bwhat\s+category\b/i },
    { name: 'suggestBudget', rx: /\b(suggest|recommend)\b[\s\S]{0,20}\bbudget\b|\bbudget\s+for\b/i },
    { name: 'forecast',    rx: /\b(forecast|predict|projection|projected|next\s+month|will\s+i\s+spend|expect)/i },
    { name: 'anomalies',   rx: /\b(anomal|unusual|spike|weird|strange)/i },
    { name: 'recommend',   rx: /\b(recommend|suggestion|advice|tips?|what\s+should\s+i)/i },
    { name: 'healthScore', rx: /\b(health\s+score|how\s+am\s+i\s+doing|overall\s+status|financial\s+health)/i },
    { name: 'topCategories', rx: /\btop\s+(\d+\s+)?(categor|spending|expense)|where\s+(is|does).*(money|spending)|biggest\s+(expense|spend)/i },
    { name: 'compare',     rx: /\b(compare|vs|versus|compared\s+to)\b/i },
    { name: 'balance',     rx: /\b(balance|net\s+worth|total\s+(money|funds)|how\s+much.*(have|got))\b/i },
    { name: 'income',      rx: /\b(income|earn|earned|salary|made)\b/i },
    { name: 'count',       rx: /\bhow\s+many\s+(transaction|txn|expense|income)/i },
    { name: 'list',        rx: /\b(list|show|display).*(transaction|expense|income)\b/i },
    { name: 'spent',       rx: /\b(spend|spent|spending|expense|expenses|paid|cost)\b/i },
  ];

  function classify(text) {
    for (const i of INTENTS) if (i.rx.test(text)) return i.name;
    // Fallback: if it contains an amount-y keyword, treat as spent query
    if (/\b(how\s+much|total|sum)\b/i.test(text)) return 'spent';
    return 'unknown';
  }

  // ============ HANDLERS ============

  function handleGreet() {
    const name = (window._appSession && window._appSession.name || '').split(' ')[0];
    return {
      text: `Hi${name ? ' ' + name : ''}! I'm your financial assistant. I can answer questions about your spending, forecast next month, suggest budgets, and more. Try "how much did I spend on food last month?" or type **help** to see everything I can do.`,
    };
  }

  function handleHelp() {
    return {
      text: [
        "Here's what I can help with:",
        "",
        "**📊 Insights**",
        "• *How much did I spend on food last month?*",
        "• *What are my top 5 categories this year?*",
        "• *How much did I earn this month?*",
        "• *Show my total balance*",
        "",
        "**🔮 Forecasting**",
        "• *Forecast next month's expenses*",
        "• *What will I spend next month?*",
        "",
        "**💡 Smart advice**",
        "• *Give me recommendations*",
        "• *Detect unusual spending*",
        "• *What's my financial health score?*",
        "• *Suggest a budget for groceries*",
        "",
        "**⚡ Actions**",
        "• *Categorize: dinner at sushi bar*",
        "• *Add expense 42 for coffee*",
      ].join('\n'),
    };
  }

  function handleSpent(text) {
    const period = extractPeriod(text);
    const cat = extractCategory(text);
    const res = queryFinances({
      type: 'expense',
      categoryId: cat ? cat.id : null,
      start: period.start,
      end: period.end,
    });
    const catLabel = cat ? ` on **${cat.icon} ${cat.name}**` : '';
    if (res.count === 0) {
      return { text: `I couldn't find any expenses${catLabel} ${period.label}.` };
    }
    const lines = [
      `You spent **${fmt(res.total)}**${catLabel} ${period.label} across **${res.count}** transaction${res.count > 1 ? 's' : ''}.`,
      `Average: ${fmt(res.avg)} per transaction.`,
    ];
    if (!cat && res.count > 0) {
      const top = categorySummary(period.start, period.end, 3);
      if (top.length) {
        lines.push('');
        lines.push('Top categories:');
        top.forEach((c, i) => lines.push(`${i + 1}. ${c.icon} ${c.name} — ${fmt(c.amount)} (${c.pct.toFixed(1)}%)`));
      }
    }
    return { text: lines.join('\n') };
  }

  function handleIncome(text) {
    const period = extractPeriod(text);
    const res = queryFinances({ type: 'income', start: period.start, end: period.end });
    if (res.count === 0) return { text: `No income recorded ${period.label}.` };
    return {
      text: `You earned **${fmt(res.total)}** ${period.label} across ${res.count} transaction${res.count > 1 ? 's' : ''}.`,
    };
  }

  function handleBalance() {
    const total = Store.getTotalBalance(bc());
    const accounts = Store.getAccounts();
    const lines = [`Your total balance is **${fmt(total)}** across ${accounts.length} account${accounts.length > 1 ? 's' : ''}.`];
    if (accounts.length) {
      lines.push('');
      accounts.slice(0, 5).forEach(a => {
        const bal = Store.getAccountBalance(a.id);
        lines.push(`• ${a.name} — ${formatCurrency(bal, a.currency)}`);
      });
    }
    return { text: lines.join('\n') };
  }

  function handleTopCategories(text) {
    const period = extractPeriod(text);
    const nMatch = text.match(/top\s+(\d+)/i);
    const n = nMatch ? parseInt(nMatch[1], 10) : 5;
    const top = categorySummary(period.start, period.end, n);
    if (!top.length) return { text: `No spending data for ${period.label}.` };
    const total = top.reduce((s, c) => s + c.amount, 0);
    const lines = [`Top ${top.length} spending categories ${period.label} (total: ${fmt(total)}):`, ''];
    top.forEach((c, i) => {
      const bar = '█'.repeat(Math.round(c.pct / 5));
      lines.push(`${i + 1}. ${c.icon} **${c.name}** — ${fmt(c.amount)} (${c.pct.toFixed(1)}%)`);
      lines.push(`   \`${bar}\``);
    });
    return { text: lines.join('\n') };
  }

  function handleForecast() {
    const f = forecast();
    if (f.monthsAnalyzed < 2) {
      return { text: 'I need at least 2 months of history to forecast. Add more transactions and try again.' };
    }
    const conf = f.confidence >= 0.75 ? 'high' : f.confidence >= 0.5 ? 'moderate' : 'low';
    const emoji = f.projectedNet >= 0 ? '✅' : '⚠️';
    return {
      text: [
        `🔮 **Next month forecast** (based on ${f.monthsAnalyzed} months of history)`,
        '',
        `• Projected expenses: **${fmt(f.projectedExpense)}**`,
        `• Projected income: **${fmt(f.projectedIncome)}**`,
        `• Projected net: ${emoji} **${fmt(f.projectedNet)}**`,
        '',
        `Confidence: **${conf}** (${pct(f.confidence)}) — uses a weighted moving average favouring recent months.`,
      ].join('\n'),
    };
  }

  function handleAnomalies() {
    const anomalies = Insights.detectAnomalies(1.5);
    if (!anomalies.length) {
      return { text: '✅ Good news — no unusual spending spikes detected in the last 6 months.' };
    }
    const lines = [`⚠️ Detected ${anomalies.length} spending spike${anomalies.length > 1 ? 's' : ''}:`, ''];
    anomalies.forEach(a => {
      lines.push(`• **${a.category}** — recent avg ${fmt(a.current)} vs baseline ${fmt(a.baseline)} (+${a.increase}%)`);
    });
    return { text: lines.join('\n') };
  }

  function handleRecommend() {
    const recs = Insights.generateRecommendations();
    if (!recs.length) {
      return { text: 'Nothing urgent to recommend right now — keep it up! 👍' };
    }
    const lines = ['💡 Here are my top recommendations:', ''];
    recs.slice(0, 5).forEach(r => {
      const tag = r.priority === 'high' ? '🔴' : r.priority === 'medium' ? '🟡' : '🟢';
      lines.push(`${tag} **${r.title}**`);
      lines.push(`   ${r.description}`);
      lines.push(`   → ${r.action}`);
      lines.push('');
    });
    return { text: lines.join('\n').trim() };
  }

  function handleHealthScore() {
    const score = Insights.getBudgetHealthScore();
    if (score === null) {
      return { text: "You don't have any budgets set yet. Create one and I'll grade your health." };
    }
    const grade = score >= 80 ? 'A 🌟' : score >= 60 ? 'B 👍' : score >= 40 ? 'C ⚠️' : 'D ❌';
    const comp = Insights.getComparison();
    const trendEmoji = comp.trend === 'increase' ? '📈' : comp.trend === 'decrease' ? '📉' : '➡️';
    return {
      text: [
        `**Financial health: ${score}/100 — ${grade}**`,
        '',
        `This month you've spent ${fmt(comp.current)} vs ${fmt(comp.previous)} last month.`,
        `${trendEmoji} That's a ${comp.trend} of ${comp.changePercent}%.`,
      ].join('\n'),
    };
  }

  function handleSuggestBudget(text) {
    const cat = extractCategory(text);
    if (!cat) {
      return { text: 'Which category should I suggest a budget for? Try *suggest a budget for food*.' };
    }
    const s = suggestBudget(cat.id);
    if (s.suggestion === 0) {
      return { text: `I don't have enough history for **${cat.name}** to suggest a budget yet.` };
    }
    return {
      text: [
        `💡 Suggested budget for ${cat.icon} **${cat.name}**: **${fmt(s.suggestion)}/month**`,
        '',
        `Based on your median spending of ${fmt(s.median)} over ${s.monthsAnalyzed} months, plus a 10% safety buffer.`,
        '',
        `Want to create it? Go to **Budgets → + Add Budget**.`,
      ].join('\n'),
    };
  }

  function handleCategorize(text) {
    const desc = text.replace(/^.*?(categori[sz]e|what\s+category(?:\s+is)?)[:\s]*/i, '').trim();
    if (!desc) return { text: 'Tell me what to categorize. Example: *categorize: dinner at sushi bar*.' };
    const res = categorizeTxn(desc);
    const confLabel = res.confidence >= 0.75 ? 'high' : res.confidence >= 0.5 ? 'moderate' : 'low';
    return {
      text: `"${desc}" → ${res.category.icon} **${res.category.name}** (${confLabel} confidence, ${pct(res.confidence)})`,
    };
  }

  function handleAddTxn(text) {
    const amount = extractAmount(text);
    const isIncome = /\bincome|earn|salary|paycheck/i.test(text);
    const type = isIncome ? 'income' : 'expense';
    if (!amount) {
      return { text: 'How much? Try *add expense 25 for coffee*.' };
    }
    let cat = extractCategory(text);
    if (!cat) {
      const res = categorizeTxn(text);
      cat = res.category;
    }
    // Matches "for X", "on X", "- X"
    const descMatch = text.match(/\b(?:for|on|-)\s+(.+)$/i);
    const description = descMatch ? descMatch[1].trim() : (cat ? cat.name : 'Quick entry');
    const accounts = Store.getAccounts();
    if (!accounts.length) return { text: 'You have no accounts yet. Create one first.' };

    const txn = Store.addTransaction({
      type,
      amount,
      currency: accounts[0].currency,
      categoryId: cat ? cat.id : 'cat-other-exp',
      accountId: accounts[0].id,
      description,
      notes: 'Added via AI assistant',
      tags: ['ai'],
      date: todayStr(),
      isRecurring: false,
    });
    return {
      text: `✅ Logged ${type}: **${fmt(amount)}** — ${cat ? cat.icon + ' ' + cat.name : 'Other'} (${description})`,
      action: { type: 'txn-added', id: txn.id },
    };
  }

  function handleUnknown(text) {
    // Try to be helpful — if the text contains a category or amount, guess the intent.
    if (extractCategory(text) || /\bmoney|spend|cost|price\b/i.test(text)) {
      return handleSpent(text);
    }
    return {
      text: [
        "I didn't quite catch that. Here are a few things I can do:",
        '',
        '• *How much did I spend last month?*',
        '• *Forecast next month*',
        '• *Recommend improvements*',
        '• *Suggest a budget for food*',
        '',
        'Or type **help** for the full list.',
      ].join('\n'),
    };
  }

  // ============ PUBLIC API ============

  /**
   * Main entry point — takes a user message, returns a response
   * object { text, action? }.
   */
  function ask(message) {
    if (!message || !message.trim()) {
      return { text: 'Ask me something about your finances!' };
    }
    const text = message.trim();
    const intent = classify(text);
    try {
      switch (intent) {
        case 'greet':         return handleGreet();
        case 'help':          return handleHelp();
        case 'spent':         return handleSpent(text);
        case 'income':        return handleIncome(text);
        case 'balance':       return handleBalance();
        case 'topCategories': return handleTopCategories(text);
        case 'forecast':      return handleForecast();
        case 'anomalies':     return handleAnomalies();
        case 'recommend':     return handleRecommend();
        case 'healthScore':   return handleHealthScore();
        case 'suggestBudget': return handleSuggestBudget(text);
        case 'categorize':    return handleCategorize(text);
        case 'addTxn':        return handleAddTxn(text);
        case 'list':          return handleSpent(text);
        case 'count':         return handleSpent(text);
        case 'compare':       return handleHealthScore();
        default:              return handleUnknown(text);
      }
    } catch (err) {
      console.error('AIAgent error:', err);
      return { text: '⚠️ Something went wrong processing that. Try rephrasing?' };
    }
  }

  /**
   * Suggested starter prompts — shown in the empty chat state.
   */
  function getSuggestions() {
    const hasTxns = Store.getTransactions().length > 0;
    if (!hasTxns) {
      return [
        'What can you do?',
        'Help me get started',
        'How do I add transactions?',
      ];
    }
    return [
      'How much did I spend this month?',
      'Forecast next month',
      'Show my top categories',
      'Give me recommendations',
      'What\'s my financial health?',
    ];
  }

  return { ask, getSuggestions, classify, extractPeriod, extractCategory };
})();
