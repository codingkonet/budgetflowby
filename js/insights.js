/**
 * Spending Insights & Recommendations Engine
 * Provides analysis, patterns, and actionable recommendations
 */

const Insights = (() => {
  // ============ ANALYSIS FUNCTIONS ============

  /**
   * Get spending summary for a date range
   */
  function getSpendingSummary(months = 3) {
    const txns = Store.getTransactions();
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);

    const filtered = txns.filter(t => {
      const tDate = new Date(t.date);
      return t.type === 'expense' && tDate >= startDate;
    });

    const total = filtered.reduce((sum, t) => sum + t.amount, 0);
    const count = filtered.length;
    const avg = count > 0 ? total / count : 0;

    return { total, count, avg, months };
  }

  /**
   * Analyze spending by category
   */
  function analyzeCategorySpending(months = 3) {
    const txns = Store.getTransactions();
    const categories = Store.getCategories();
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);

    const categoryMap = {};
    categories.forEach(cat => {
      if (cat.type === 'expense') {
        categoryMap[cat.id] = { ...cat, total: 0, count: 0, transactions: [] };
      }
    });

    txns.forEach(t => {
      const tDate = new Date(t.date);
      if (t.type === 'expense' && tDate >= startDate && categoryMap[t.categoryId]) {
        categoryMap[t.categoryId].total += t.amount;
        categoryMap[t.categoryId].count += 1;
        categoryMap[t.categoryId].transactions.push(t);
      }
    });

    return Object.values(categoryMap)
      .filter(cat => cat.total > 0)
      .sort((a, b) => b.total - a.total)
      .map(cat => ({
        ...cat,
        avg: cat.total / cat.count,
        percentage: 0
      }));
  }

  /**
   * Calculate monthly trend
   */
  function getMonthlyTrend(months = 6) {
    const txns = Store.getTransactions();
    const monthlyData = {};

    for (let i = months - 1; i >= 0; i--) {
      const date = new Date();
      date.setMonth(date.getMonth() - i);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      monthlyData[key] = { income: 0, expense: 0, net: 0 };
    }

    txns.forEach(t => {
      const tDate = new Date(t.date);
      const key = `${tDate.getFullYear()}-${String(tDate.getMonth() + 1).padStart(2, '0')}`;
      if (monthlyData[key]) {
        if (t.type === 'income') monthlyData[key].income += t.amount;
        if (t.type === 'expense') monthlyData[key].expense += t.amount;
      }
    });

    Object.keys(monthlyData).forEach(key => {
      monthlyData[key].net = monthlyData[key].income - monthlyData[key].expense;
    });

    return monthlyData;
  }

  /**
   * Detect unusual spending patterns
   */
  function detectAnomalies(sensitivity = 1.5) {
    const categories = analyzeCategorySpending(6);
    const anomalies = [];

    categories.forEach(cat => {
      if (cat.transactions.length < 2) return;

      const amounts = cat.transactions.map(t => t.amount);
      const avg = amounts.reduce((a, b) => a + b) / amounts.length;
      const variance = amounts.reduce((sum, val) => sum + Math.pow(val - avg, 2), 0) / amounts.length;
      const stdDev = Math.sqrt(variance);

      const recent = cat.transactions.slice(0, 5);
      const recentAvg = recent.reduce((a, b) => a + b.amount, 0) / recent.length;

      if (recentAvg > avg * sensitivity) {
        const increase = ((recentAvg - avg) / avg * 100).toFixed(1);
        anomalies.push({
          category: cat.name,
          type: 'increase',
          current: recentAvg,
          baseline: avg,
          increase,
          message: `Spending on ${cat.name} increased ${increase}% recently`,
        });
      }
    });

    return anomalies;
  }

  // ============ RECOMMENDATION ENGINE ============

  /**
   * Generate actionable recommendations
   */
  function generateRecommendations() {
    const recommendations = [];
    const summary = getSpendingSummary(3);
    const categories = analyzeCategorySpending(3);
    const monthlyTrend = getMonthlyTrend(6);
    const budgets = Store.getBudgets();
    const baseCur = Store.getSettings().baseCurrency;

    // Recommendation 1: Overspending categories
    categories.slice(0, 3).forEach(cat => {
      const budget = budgets.find(b => b.categoryId === cat.id);
      if (budget && cat.total > budget.amount) {
        const overspend = ((cat.total - budget.amount) / budget.amount * 100).toFixed(0);
        recommendations.push({
          priority: 'high',
          icon: '🚨',
          title: `Over Budget: ${cat.name}`,
          description: `You've exceeded the budget by ${overspend}%`,
          action: `Review and reduce ${cat.name} spending`,
          category: cat.name,
          amount: cat.total - budget.amount,
        });
      }
    });

    // Recommendation 2: Category spike detection
    const anomalies = detectAnomalies();
    anomalies.forEach(anomaly => {
      recommendations.push({
        priority: 'medium',
        icon: '📈',
        title: `Spending Spike: ${anomaly.category}`,
        description: `${anomaly.category} spending increased ${anomaly.increase}% recently`,
        action: `Check recent ${anomaly.category} transactions`,
        category: anomaly.category,
        amount: anomaly.current,
      });
    });

    // Recommendation 3: Savings opportunity
    const topSpenders = categories.slice(0, 5);
    if (topSpenders.length > 0) {
      const potential = topSpenders
        .filter(cat => cat.avg > 20)
        .map(cat => ({ category: cat.name, savings: cat.avg * 0.1 }));

      if (potential.length > 0) {
        const totalSavings = potential.reduce((sum, p) => sum + p.savings, 0);
        recommendations.push({
          priority: 'low',
          icon: '💰',
          title: 'Savings Opportunity',
          description: `Cutting 10% from top categories could save ${formatCurrency(totalSavings, baseCur)}/month`,
          action: 'Review spending habits and find cost-saving alternatives',
          amount: totalSavings,
        });
      }
    }

    // Recommendation 4: Income vs Expense balance
    const monthTrends = Object.values(monthlyTrend);
    const avgNet = monthTrends.length
      ? monthTrends.reduce((sum, m) => sum + m.net, 0) / monthTrends.length
      : 0;
    if (avgNet < 0) {
      recommendations.push({
        priority: 'high',
        icon: '⚠️',
        title: 'Negative Net Flow',
        description: `You're spending more than earning (avg: ${formatCurrency(avgNet, baseCur)}/month)`,
        action: 'Increase income or reduce expenses',
        amount: Math.abs(avgNet),
      });
    } else if (avgNet > 0) {
      recommendations.push({
        priority: 'low',
        icon: '✅',
        title: 'Positive Savings Rate',
        description: `You're saving ${formatCurrency(avgNet, baseCur)}/month on average`,
        action: 'Keep up the good work and consider investing these savings',
        amount: avgNet,
      });
    }

    // Recommendation 5: Bill/Subscription check
    const recurring = Store.getRecurring();
    const monthlyRecurring = recurring
      .filter(r => ['monthly', 'quarterly', 'yearly'].includes(r.frequency))
      .reduce((sum, r) => {
        const freq = r.frequency === 'yearly' ? 12 : r.frequency === 'quarterly' ? 4 : 1;
        return sum + (r.amount / freq);
      }, 0);

    if (summary.total > 0 && monthlyRecurring > summary.total * 0.3) {
      recommendations.push({
        priority: 'medium',
        icon: '🔔',
        title: 'High Recurring Expenses',
        description: `Recurring payments account for ${((monthlyRecurring / summary.total) * 100).toFixed(0)}% of spending`,
        action: 'Review subscriptions and cancel unused services',
        amount: monthlyRecurring,
      });
    }

    return recommendations.sort((a, b) => {
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });
  }

  /**
   * Compare spending to previous period
   */
  function getComparison() {
    const txns = Store.getTransactions();
    const now = new Date();

    const currentStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const currentEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevEnd = new Date(now.getFullYear(), now.getMonth(), 0);

    const current = txns.filter(t => {
      const d = new Date(t.date);
      return t.type === 'expense' && d >= currentStart && d <= currentEnd;
    }).reduce((sum, t) => sum + t.amount, 0);

    const previous = txns.filter(t => {
      const d = new Date(t.date);
      return t.type === 'expense' && d >= prevStart && d <= prevEnd;
    }).reduce((sum, t) => sum + t.amount, 0);

    const change = current - previous;
    const changePercent = previous > 0 ? ((change / previous) * 100).toFixed(1) : 0;

    return {
      current,
      previous,
      change,
      changePercent,
      trend: change > 0 ? 'increase' : change < 0 ? 'decrease' : 'stable',
    };
  }

  /**
   * Get budget health score (0-100)
   */
  function getBudgetHealthScore() {
    const budgets = Store.getBudgets();
    if (budgets.length === 0) return null;

    const scores = budgets.map(b => {
      const txns = Store.getTransactions().filter(t =>
        t.categoryId === b.categoryId && t.type === 'expense'
      );
      const spent = txns.reduce((sum, t) => sum + t.amount, 0);
      const usage = Math.min((spent / b.amount) * 100, 100);
      return 100 - usage;
    });

    return Math.round(scores.reduce((a, b) => a + b) / scores.length);
  }

  /**
   * Get top spending insights
   */
  function getTopInsights(limit = 3) {
    const categories = analyzeCategorySpending(3);
    const total = categories.reduce((sum, c) => sum + c.total, 0);

    return categories.slice(0, limit).map((cat, idx) => ({
      rank: idx + 1,
      category: cat.name,
      categoryId: cat.id,
      amount: cat.total,
      percentage: total > 0 ? ((cat.total / total) * 100).toFixed(1) : '0.0',
      avgTransaction: (cat.total / cat.count).toFixed(2),
      transactionCount: cat.count,
    }));
  }

  // ============ PUBLIC API ============

  return {
    getSpendingSummary,
    analyzeCategorySpending,
    getMonthlyTrend,
    detectAnomalies,
    generateRecommendations,
    getComparison,
    getBudgetHealthScore,
    getTopInsights,
  };
})();
