# 💰 BudgetFlow

A free, private, multi-currency personal budget manager that runs entirely in your browser — no server, no cloud, no subscription.

![BudgetFlow](https://img.shields.io/badge/version-1.0-blue) ![License](https://img.shields.io/badge/license-MIT-green) ![Offline](https://img.shields.io/badge/works-offline-brightgreen)

## ✨ Features

- **27 currencies** — USD, EUR, GBP, JPY, MAD, DZD, TND, AED and more, with auto-conversion
- **Dashboard** — KPI cards, income/expense bar chart, balance trend, category donut
- **Transactions** — Add, edit, delete, filter, search, bulk actions
- **Accounts** — Checking, savings, cash, credit cards, investments; transfers between accounts
- **Budgets** — Monthly/quarterly/yearly limits per category with alert thresholds
- **Reports** — Monthly summary, trend line, category breakdown
- **Recurring transactions** — Auto-created on schedule (daily → yearly)
- **Import** — CSV and Excel (.xlsx) with column mapping and preview
- **Export** — Excel (4 sheets), PDF (styled with charts), CSV
- **Dark / Light mode**
- **100% private** — all data in `localStorage`, nothing sent anywhere
- **Works offline** — all libraries bundled locally

## 🚀 Quick Start

### Option 1 — Open directly
Double-click `index.html` (landing page) or `app.html` (app). Works in any modern browser.

### Option 2 — Local server (recommended for full feature support)
```powershell
powershell -ExecutionPolicy Bypass -File server.ps1
```
Then open **http://localhost:8080**

### Option 3 — Python
```bash
python -m http.server 8080
```

## 📁 Project Structure

```
budget-manager/
├── index.html          # Landing page (signup / login)
├── app.html            # Main budget app
├── server.ps1          # One-click PowerShell HTTP server
├── css/
│   └── style.css       # All styles + dark mode
├── js/
│   ├── auth.js         # localStorage auth (signup / login / session)
│   ├── data.js         # Currencies, categories, constants
│   ├── store.js        # State management (localStorage)
│   ├── charts.js       # Chart.js wrappers
│   ├── export.js       # Excel / PDF / CSV export
│   ├── import.js       # Excel / CSV import
│   └── app.js          # UI engine — all pages & modals
└── lib/                # Bundled libraries (offline support)
    ├── chart.js
    ├── xlsx.js
    ├── jspdf.js
    └── jspdf-autotable.js
```

## 🛠 Tech Stack

| Library | Purpose |
|---|---|
| [Chart.js](https://www.chartjs.org/) | Charts |
| [SheetJS (xlsx)](https://sheetjs.com/) | Excel read/write |
| [jsPDF](https://github.com/parallax/jsPDF) | PDF generation |
| [jspdf-autotable](https://github.com/simonbengtsson/jsPDF-AutoTable) | PDF tables |
| [Inter](https://fonts.google.com/specimen/Inter) | Font |

All libraries are bundled in `lib/` for offline use.

## 🔒 Privacy

All data is stored in your browser's `localStorage`. No data is ever sent to any server. Your financial information never leaves your device.

## 📄 License

MIT — free to use, modify and distribute.
