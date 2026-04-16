// ─── EXPORT UTILITIES ─────────────────────────────────────────────────────────
const Exporter = (() => {

  // ── CSV ───────────────────────────────────────────────────────────────────
  function transactionsToCSV(transactions, categories, accounts) {
    const header = ['Date','Type','Description','Amount','Currency','Category','Account','To Account','Notes','Tags'];
    const rows = transactions.map(t => {
      const cat  = categories.find(c => c.id === t.categoryId);
      const acct = accounts.find(a => a.id === t.accountId);
      const toAc = accounts.find(a => a.id === t.toAccountId);
      return [
        t.date, t.type, `"${(t.description||'').replace(/"/g,'""')}"`,
        t.amount, t.currency,
        cat  ? cat.name  : '',
        acct ? acct.name : '',
        toAc ? toAc.name : '',
        `"${(t.notes||'').replace(/"/g,'""')}"`,
        (t.tags||[]).join(';'),
      ].join(',');
    });
    return [header.join(','), ...rows].join('\n');
  }

  function downloadCSV(transactions, categories, accounts, filename) {
    const csv  = transactionsToCSV(transactions, categories, accounts);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, filename || 'transactions.csv');
  }

  // ── Excel (SheetJS) ───────────────────────────────────────────────────────
  function downloadExcel(transactions, categories, accounts, budgets, baseCurrency, filename) {
    const XLSX = window.XLSX;
    if (!XLSX) { alert('Excel library not loaded.'); return; }

    const wb = XLSX.utils.book_new();

    // Sheet 1: Transactions
    const txnRows = transactions.map(t => {
      const cat  = categories.find(c => c.id === t.categoryId);
      const acct = accounts.find(a => a.id === t.accountId);
      const toAc = accounts.find(a => a.id === t.toAccountId);
      return {
        Date:         t.date,
        Type:         t.type,
        Description:  t.description || '',
        Amount:       t.amount,
        Currency:     t.currency,
        Category:     cat  ? cat.name  : '',
        Account:      acct ? acct.name : '',
        'To Account': toAc ? toAc.name : '',
        Notes:        t.notes || '',
        Tags:         (t.tags||[]).join(', '),
        Recurring:    t.isRecurring ? 'Yes' : 'No',
      };
    });
    const ws1 = XLSX.utils.json_to_sheet(txnRows);
    ws1['!cols'] = [
      {wch:12},{wch:10},{wch:30},{wch:12},{wch:8},
      {wch:20},{wch:20},{wch:20},{wch:30},{wch:15},{wch:10}
    ];
    XLSX.utils.book_append_sheet(wb, ws1, 'Transactions');

    // Sheet 2: Accounts
    const acctRows = accounts.map(a => ({
      Name:     a.name,
      Type:     a.type,
      Currency: a.currency,
      Balance:  Store.getAccountBalance(a.id),
      'Balance (Base)': convertCurrency(Store.getAccountBalance(a.id), a.currency, baseCurrency),
      'Base Currency': baseCurrency,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(acctRows), 'Accounts');

    // Sheet 3: Budgets
    if (budgets.length > 0) {
      const budgetRows = budgets.map(b => {
        const cat    = categories.find(c => c.id === b.categoryId);
        const status = Store.getBudgetStatus(b.id, baseCurrency);
        return {
          Category:   cat ? cat.name : '',
          Period:     b.period,
          Limit:      b.amount,
          Currency:   b.currency,
          Spent:      status ? status.spent.toFixed(2) : 0,
          Remaining:  status ? status.remaining.toFixed(2) : 0,
          'Used (%)': status ? status.percentage.toFixed(1) : 0,
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(budgetRows), 'Budgets');
    }

    // Sheet 4: Monthly Summary
    const year = new Date().getFullYear();
    const monthly = Store.getMonthlyReport(year, baseCurrency);
    const summaryRows = monthly.map(m => ({
      Month:    m.monthName,
      Income:   +m.income.toFixed(2),
      Expenses: +m.expenses.toFixed(2),
      Net:      +m.net.toFixed(2),
      Currency: baseCurrency,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Monthly Summary');

    XLSX.writeFile(wb, filename || 'budget-manager.xlsx');
  }

  // ── PDF (jsPDF) ───────────────────────────────────────────────────────────
  function downloadPDF(transactions, categories, accounts, baseCurrency, filters, filename) {
    const { jsPDF } = window.jspdf;
    if (!jsPDF) { alert('PDF library not loaded.'); return; }

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const now   = new Date().toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' });

    // Header bar
    doc.setFillColor(59, 130, 246);
    doc.rect(0, 0, pageW, 18, 'F');
    doc.setTextColor(255,255,255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('Budget Manager — Transaction Report', 14, 12);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Generated: ${now}`, pageW - 14, 12, { align: 'right' });

    // Summary row
    let totalIncome = 0, totalExpense = 0;
    transactions.forEach(t => {
      const acct = accounts.find(a => a.id === t.accountId);
      const amt  = acct ? convertCurrency(t.amount, acct.currency, baseCurrency) : t.amount;
      if (t.type === 'income')  totalIncome   += amt;
      if (t.type === 'expense') totalExpense  += amt;
    });

    doc.setTextColor(30,41,59);
    doc.setFontSize(9);
    const summaryY = 26;
    const boxW = (pageW - 28) / 3;
    const boxes = [
      { label: 'Total Income',  value: formatCurrency(totalIncome,            baseCurrency), color: [220,252,231] },
      { label: 'Total Expenses',value: formatCurrency(totalExpense,           baseCurrency), color: [254,226,226] },
      { label: 'Net Balance',   value: formatCurrency(totalIncome-totalExpense,baseCurrency), color: [219,234,254] },
    ];
    boxes.forEach((b, i) => {
      const x = 14 + i * (boxW + 4);
      doc.setFillColor(...b.color);
      doc.roundedRect(x, summaryY, boxW, 12, 2, 2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(100,116,139);
      doc.text(b.label.toUpperCase(), x+4, summaryY+4.5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(30,41,59);
      doc.text(b.value, x+4, summaryY+9.5);
    });

    // Filter label
    if (filters && (filters.startDate || filters.endDate)) {
      doc.setFontSize(8); doc.setFont('helvetica', 'italic'); doc.setTextColor(100,116,139);
      doc.text(`Period: ${filters.startDate || '—'} to ${filters.endDate || '—'}`, 14, summaryY+18);
    }

    // Transactions table
    const tableData = transactions.slice(0, 500).map(t => {
      const cat  = categories.find(c => c.id === t.categoryId);
      const acct = accounts.find(a => a.id === t.accountId);
      const toAc = accounts.find(a => a.id === t.toAccountId);
      return [
        t.date,
        t.type.charAt(0).toUpperCase() + t.type.slice(1),
        (t.description || '').substring(0, 35),
        formatCurrency(t.amount, t.currency),
        cat  ? cat.name  : '—',
        acct ? acct.name : '—',
        toAc ? toAc.name : '—',
        t.notes ? t.notes.substring(0, 25) : '—',
      ];
    });

    doc.autoTable({
      startY: summaryY + (filters && (filters.startDate || filters.endDate) ? 24 : 18),
      head: [['Date','Type','Description','Amount','Category','Account','To Acct','Notes']],
      body: tableData,
      theme: 'striped',
      headStyles: { fillColor: [59,130,246], textColor: 255, fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { fontSize: 7.5, textColor: [30,41,59] },
      alternateRowStyles: { fillColor: [248,250,252] },
      columnStyles: {
        0: { cellWidth: 22 }, 1: { cellWidth: 18 }, 2: { cellWidth: 52 },
        3: { cellWidth: 28, halign: 'right' }, 4: { cellWidth: 32 },
        5: { cellWidth: 28 }, 6: { cellWidth: 28 }, 7: { cellWidth: 40 },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 1) {
          const type = data.cell.raw;
          if (type === 'Income')   data.cell.styles.textColor = [22,163,74];
          if (type === 'Expense')  data.cell.styles.textColor = [220,38,38];
          if (type === 'Transfer') data.cell.styles.textColor = [79,70,229];
        }
      },
      margin: { left: 14, right: 14 },
    });

    // Page numbers
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(7); doc.setTextColor(150,150,150);
      doc.text(`Page ${i} of ${pageCount}`, pageW - 14, doc.internal.pageSize.getHeight() - 6, { align: 'right' });
      doc.text('Budget Manager', 14, doc.internal.pageSize.getHeight() - 6);
    }

    doc.save(filename || 'transactions.pdf');
  }

  // ── PDF: Budget Report ────────────────────────────────────────────────────
  function downloadBudgetPDF(budgets, categories, baseCurrency) {
    const { jsPDF } = window.jspdf;
    if (!jsPDF) { alert('PDF library not loaded.'); return; }
    const doc  = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const now   = new Date().toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' });

    doc.setFillColor(59,130,246);
    doc.rect(0,0,pageW,18,'F');
    doc.setTextColor(255,255,255); doc.setFontSize(14); doc.setFont('helvetica','bold');
    doc.text('Budget Manager — Budget Report', 14, 12);
    doc.setFontSize(9); doc.setFont('helvetica','normal');
    doc.text(`Generated: ${now}`, pageW-14, 12, { align:'right' });

    const tableData = budgets.map(b => {
      const cat    = categories.find(c => c.id === b.categoryId);
      const status = Store.getBudgetStatus(b.id, baseCurrency);
      return [
        cat ? cat.name : '—',
        b.period,
        formatCurrency(convertCurrency(b.amount, b.currency, baseCurrency), baseCurrency),
        status ? formatCurrency(status.spent, baseCurrency) : '—',
        status ? formatCurrency(status.remaining, baseCurrency) : '—',
        status ? `${status.percentage.toFixed(1)}%` : '—',
        status ? (status.isOverBudget ? 'OVER BUDGET' : status.isNearLimit ? 'Near Limit' : 'OK') : '—',
      ];
    });

    doc.autoTable({
      startY: 26,
      head: [['Category','Period','Budget Limit','Spent','Remaining','Used %','Status']],
      body: tableData,
      theme: 'striped',
      headStyles: { fillColor: [59,130,246], textColor: 255, fontStyle: 'bold', fontSize: 9 },
      bodyStyles: { fontSize: 8.5 },
      alternateRowStyles: { fillColor: [248,250,252] },
      didParseCell: data => {
        if (data.section === 'body' && data.column.index === 6) {
          const v = data.cell.raw;
          if (v === 'OVER BUDGET') data.cell.styles.textColor = [220,38,38];
          else if (v === 'Near Limit') data.cell.styles.textColor = [245,158,11];
          else data.cell.styles.textColor = [22,163,74];
        }
      },
      margin: { left:14, right:14 },
    });
    doc.save('budget-report.pdf');
  }

  // ── PDF: Monthly Report ───────────────────────────────────────────────────
  function downloadMonthlyPDF(year, baseCurrency) {
    const { jsPDF } = window.jspdf;
    if (!jsPDF) return;
    const doc   = new jsPDF({ unit:'mm', format:'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const data  = Store.getMonthlyReport(year, baseCurrency);
    const totInc = data.reduce((s,d) => s+d.income,   0);
    const totExp = data.reduce((s,d) => s+d.expenses, 0);

    doc.setFillColor(59,130,246); doc.rect(0,0,pageW,18,'F');
    doc.setTextColor(255,255,255); doc.setFontSize(14); doc.setFont('helvetica','bold');
    doc.text(`Budget Manager — ${year} Annual Report`, 14, 12);

    doc.autoTable({
      startY: 26,
      head: [['Month','Income','Expenses','Net Balance']],
      body: data.map(d => [
        d.monthName,
        formatCurrency(d.income,   baseCurrency),
        formatCurrency(d.expenses, baseCurrency),
        formatCurrency(d.net,      baseCurrency),
      ]),
      foot: [['TOTAL', formatCurrency(totInc, baseCurrency), formatCurrency(totExp, baseCurrency), formatCurrency(totInc-totExp, baseCurrency)]],
      theme: 'striped',
      headStyles: { fillColor: [59,130,246], textColor:255, fontStyle:'bold' },
      footStyles: { fillColor: [241,245,249], fontStyle:'bold', textColor:[30,41,59] },
      columnStyles: { 1:{ halign:'right' }, 2:{ halign:'right' }, 3:{ halign:'right' } },
      didParseCell: data => {
        if (data.section === 'body' && data.column.index === 3) {
          data.cell.styles.textColor = parseFloat(data.cell.raw) >= 0 ? [22,163,74] : [220,38,38];
        }
      },
      margin: { left:14, right:14 },
    });
    doc.save(`annual-report-${year}.pdf`);
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a   = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return { downloadCSV, downloadExcel, downloadPDF, downloadBudgetPDF, downloadMonthlyPDF };
})();
