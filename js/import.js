// ─── IMPORT UTILITIES ─────────────────────────────────────────────────────────
const Importer = (() => {

  // Normalize a raw row from CSV or Excel into a transaction shape
  function normalizeRow(row, defaultCurrency) {
    const type = (row['Type'] || row['type'] || 'expense').toLowerCase().trim();
    const validTypes = ['income','expense','transfer'];
    const normType = validTypes.includes(type) ? type : 'expense';

    const amount = parseFloat(String(row['Amount'] || row['amount'] || '0').replace(/[^0-9.-]/g,'')) || 0;
    const currency = (row['Currency'] || row['currency'] || defaultCurrency || 'USD').toUpperCase().trim();
    const date = normalizeDate(row['Date'] || row['date'] || '');
    const description = String(row['Description'] || row['description'] || 'Imported').trim();
    const notes = String(row['Notes'] || row['notes'] || '').trim();
    const tagsRaw = String(row['Tags'] || row['tags'] || '');
    const tags = tagsRaw ? tagsRaw.split(/[;,]/).map(t => t.trim()).filter(Boolean) : [];

    // Match category by name
    const catName = String(row['Category'] || row['category'] || '').trim().toLowerCase();
    let categoryId = 'cat-other-exp';
    if (normType === 'income') categoryId = 'cat-other-inc';
    if (normType === 'transfer') categoryId = 'cat-transfer';
    if (catName) {
      const match = Store.getCategories().find(c => c.name.toLowerCase() === catName || c.id === catName);
      if (match) categoryId = match.id;
    }

    // Match account by name
    const acctName = String(row['Account'] || row['account'] || '').trim().toLowerCase();
    const toAcctName = String(row['To Account'] || row['to_account'] || row['toAccount'] || '').trim().toLowerCase();
    let accountId = Store.getAccounts()[0]?.id || '';
    let toAccountId = undefined;
    if (acctName) {
      const match = Store.getAccounts().find(a => a.name.toLowerCase() === acctName || a.id === acctName);
      if (match) accountId = match.id;
    }
    if (toAcctName) {
      const match = Store.getAccounts().find(a => a.name.toLowerCase() === toAcctName || a.id === toAcctName);
      if (match) toAccountId = match.id;
    }

    return { type: normType, amount, currency, date, description, notes, tags, categoryId, accountId, toAccountId, isRecurring: false };
  }

  function normalizeDate(raw) {
    if (!raw) return todayStr();
    const s = String(raw).trim();
    // Try ISO format first
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    // Try DD/MM/YYYY or MM/DD/YYYY
    const parts = s.split(/[\/\-\.]/);
    if (parts.length === 3) {
      const [a, b, c] = parts;
      if (c.length === 4) {
        // DD/MM/YYYY
        if (parseInt(a) > 12) return `${c}-${b.padStart(2,'0')}-${a.padStart(2,'0')}`;
        return `${c}-${a.padStart(2,'0')}-${b.padStart(2,'0')}`;
      }
      if (a.length === 4) {
        return `${a}-${b.padStart(2,'0')}-${c.padStart(2,'0')}`;
      }
    }
    // Excel serial date number
    const num = parseInt(s);
    if (!isNaN(num) && num > 40000) {
      const d = new Date(Date.UTC(1899, 11, 30) + num * 86400000);
      return d.toISOString().slice(0, 10);
    }
    const d = new Date(s);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    return todayStr();
  }

  // Parse CSV text into array of objects
  function parseCSVText(text) {
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) return [];
    const headers = parseCSVLine(lines[0]);
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      const vals = parseCSVLine(lines[i]);
      const obj  = {};
      headers.forEach((h, idx) => { obj[h.trim()] = vals[idx] !== undefined ? vals[idx] : ''; });
      rows.push(obj);
    }
    return rows;
  }

  function parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i+1] === '"') { current += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        result.push(current); current = '';
      } else {
        current += ch;
      }
    }
    result.push(current);
    return result;
  }

  // Import from CSV file
  function fromCSVFile(file, defaultCurrency) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => {
        try {
          const rows = parseCSVText(e.target.result);
          const normalized = rows.map(r => normalizeRow(r, defaultCurrency)).filter(r => r.amount > 0 && r.date);
          resolve(normalized);
        } catch(err) { reject(err); }
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsText(file);
    });
  }

  // Import from Excel file
  function fromExcelFile(file, defaultCurrency) {
    return new Promise((resolve, reject) => {
      const XLSX = window.XLSX;
      if (!XLSX) { reject(new Error('Excel library not loaded')); return; }
      const reader = new FileReader();
      reader.onload = e => {
        try {
          const wb    = XLSX.read(new Uint8Array(e.target.result), { type:'array', cellDates: true });
          const ws    = wb.Sheets[wb.SheetNames[0]];
          const rows  = XLSX.utils.sheet_to_json(ws, { defval: '' });
          const normalized = rows.map(r => normalizeRow(r, defaultCurrency)).filter(r => r.amount > 0 && r.date);
          resolve(normalized);
        } catch(err) { reject(err); }
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsArrayBuffer(file);
    });
  }

  // Validate rows and return { valid, errors }
  function validate(rows) {
    const errors = [];
    rows.forEach((r, i) => {
      if (!r.date)            errors.push(`Row ${i+1}: missing date`);
      if (!r.amount || r.amount <= 0) errors.push(`Row ${i+1}: invalid amount "${r.amount}"`);
      if (!['income','expense','transfer'].includes(r.type)) errors.push(`Row ${i+1}: invalid type "${r.type}"`);
    });
    return { valid: errors.length === 0, errors };
  }

  return { fromCSVFile, fromExcelFile, validate, normalizeRow };
})();
