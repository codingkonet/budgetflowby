// ─── CHARTS ───────────────────────────────────────────────────────────────────
const Charts = (() => {
  const instances = {};

  function destroyChart(id) {
    if (instances[id]) { instances[id].destroy(); delete instances[id]; }
  }

  function isDark() { return document.documentElement.classList.contains('dark'); }
  function gridColor()  { return isDark() ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)'; }
  function textColor()  { return isDark() ? '#94a3b8' : '#64748b'; }
  function tooltipBg()  { return isDark() ? '#1e293b' : '#fff'; }
  function tooltipText(){ return isDark() ? '#e2e8f0' : '#1e293b'; }

  function baseOptions(currency) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: textColor(), font: { family: 'Inter, sans-serif', size: 12 }, padding: 16, boxWidth: 12 } },
        tooltip: {
          backgroundColor: tooltipBg(),
          titleColor: tooltipText(),
          bodyColor: tooltipText(),
          borderColor: isDark() ? '#334155' : '#e2e8f0',
          borderWidth: 1,
          padding: 12,
          callbacks: {
            label: ctx => ' ' + formatCurrency(ctx.parsed.y ?? ctx.parsed, currency),
          }
        },
      },
      scales: {
        x: { ticks: { color: textColor() }, grid: { color: gridColor() } },
        y: { ticks: { color: textColor(), callback: v => formatCurrency(v, currency) }, grid: { color: gridColor() } },
      },
    };
  }

  // Monthly income vs expense bar chart
  function renderMonthlyBar(canvasId, data, currency) {
    destroyChart(canvasId);
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const opts = baseOptions(currency);
    opts.plugins.tooltip.callbacks.label = ctx => ` ${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y, currency)}`;
    instances[canvasId] = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: data.map(d => d.monthName),
        datasets: [
          { label: 'Income',  data: data.map(d => d.income),   backgroundColor: 'rgba(34,197,94,0.8)',  borderRadius: 6 },
          { label: 'Expense', data: data.map(d => d.expenses), backgroundColor: 'rgba(239,68,68,0.8)',  borderRadius: 6 },
        ],
      },
      options: opts,
    });
  }

  // Category donut chart
  function renderCategoryDonut(canvasId, data, currency) {
    destroyChart(canvasId);
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    instances[canvasId] = new Chart(canvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: data.map(d => d.name),
        datasets: [{
          data: data.map(d => d.amount),
          backgroundColor: data.map(d => d.color),
          borderWidth: 2,
          borderColor: isDark() ? '#1e293b' : '#fff',
          hoverOffset: 8,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: { position: 'right', labels: { color: textColor(), font: { size: 12 }, padding: 12, boxWidth: 12 } },
          tooltip: {
            backgroundColor: tooltipBg(), titleColor: tooltipText(), bodyColor: tooltipText(),
            borderColor: isDark() ? '#334155' : '#e2e8f0', borderWidth: 1, padding: 12,
            callbacks: {
              label: ctx => ` ${formatCurrency(ctx.raw, currency)} (${ctx.raw && data[ctx.dataIndex] ? data[ctx.dataIndex].pct.toFixed(1) : 0}%)`,
            }
          },
        },
      },
    });
  }

  // Balance trend line chart (12 months)
  function renderTrendLine(canvasId, monthlyData, currency) {
    destroyChart(canvasId);
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    let cumulative = 0;
    const balances = monthlyData.map(d => { cumulative += d.net; return cumulative; });
    const opts = baseOptions(currency);
    opts.plugins.legend = { display: false };
    opts.scales.y.ticks.callback = v => formatCurrency(v, currency);
    instances[canvasId] = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: monthlyData.map(d => d.monthName),
        datasets: [{
          label: 'Balance',
          data: balances,
          borderColor: '#3B82F6',
          backgroundColor: 'rgba(59,130,246,0.12)',
          borderWidth: 2.5,
          pointBackgroundColor: '#3B82F6',
          pointRadius: 4,
          fill: true,
          tension: 0.4,
        }],
      },
      options: opts,
    });
  }

  // Yearly comparison bar chart
  function renderYearlyBar(canvasId, years, data, currency) {
    destroyChart(canvasId);
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const colors = ['rgba(59,130,246,0.8)', 'rgba(168,85,247,0.8)', 'rgba(245,158,11,0.8)'];
    const opts = baseOptions(currency);
    opts.plugins.tooltip.callbacks.label = ctx => ` ${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y, currency)}`;
    instances[canvasId] = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: MONTH_NAMES,
        datasets: years.map((y, i) => ({
          label: String(y),
          data: data[y].map(d => d.net),
          backgroundColor: colors[i % colors.length],
          borderRadius: 4,
        })),
      },
      options: opts,
    });
  }

  // Account balances horizontal bar
  function renderAccountBars(canvasId, acctData, currency) {
    destroyChart(canvasId);
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const opts = {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: tooltipBg(), titleColor: tooltipText(), bodyColor: tooltipText(),
          borderColor: isDark() ? '#334155' : '#e2e8f0', borderWidth: 1, padding: 12,
          callbacks: { label: ctx => ` ${formatCurrency(ctx.parsed.x, currency)}` },
        },
      },
      scales: {
        x: { ticks: { color: textColor(), callback: v => formatCurrency(v, currency) }, grid: { color: gridColor() } },
        y: { ticks: { color: textColor() }, grid: { display: false } },
      },
    };
    instances[canvasId] = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: acctData.map(a => a.name),
        datasets: [{ data: acctData.map(a => a.balance), backgroundColor: acctData.map(a => a.color + 'cc'), borderRadius: 6 }],
      },
      options: opts,
    });
  }

  function refreshAll(currency) {
    // Trigger resize to update colors after theme change
    Object.values(instances).forEach(c => c.update());
  }

  return { renderMonthlyBar, renderCategoryDonut, renderTrendLine, renderYearlyBar, renderAccountBars, destroyChart, refreshAll };
})();
