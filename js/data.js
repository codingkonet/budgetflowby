// ─── CURRENCIES ───────────────────────────────────────────────────────────────
const CURRENCIES = {
  USD: { code: 'USD', name: 'US Dollar',        symbol: '$',  flag: '🇺🇸', dec: 2, rate: 1 },
  EUR: { code: 'EUR', name: 'Euro',              symbol: '€',  flag: '🇪🇺', dec: 2, rate: 0.92 },
  GBP: { code: 'GBP', name: 'British Pound',    symbol: '£',  flag: '🇬🇧', dec: 2, rate: 0.79 },
  JPY: { code: 'JPY', name: 'Japanese Yen',     symbol: '¥',  flag: '🇯🇵', dec: 0, rate: 149.5 },
  CAD: { code: 'CAD', name: 'Canadian Dollar',  symbol: 'C$', flag: '🇨🇦', dec: 2, rate: 1.36 },
  AUD: { code: 'AUD', name: 'Australian Dollar',symbol: 'A$', flag: '🇦🇺', dec: 2, rate: 1.53 },
  CHF: { code: 'CHF', name: 'Swiss Franc',      symbol: 'Fr', flag: '🇨🇭', dec: 2, rate: 0.89 },
  CNY: { code: 'CNY', name: 'Chinese Yuan',     symbol: '¥',  flag: '🇨🇳', dec: 2, rate: 7.24 },
  INR: { code: 'INR', name: 'Indian Rupee',     symbol: '₹',  flag: '🇮🇳', dec: 2, rate: 83.1 },
  BRL: { code: 'BRL', name: 'Brazilian Real',   symbol: 'R$', flag: '🇧🇷', dec: 2, rate: 4.97 },
  MXN: { code: 'MXN', name: 'Mexican Peso',     symbol: '$',  flag: '🇲🇽', dec: 2, rate: 17.15 },
  KRW: { code: 'KRW', name: 'South Korean Won', symbol: '₩',  flag: '🇰🇷', dec: 0, rate: 1325 },
  SGD: { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', flag: '🇸🇬', dec: 2, rate: 1.34 },
  HKD: { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$',flag: '🇭🇰', dec: 2, rate: 7.82 },
  NOK: { code: 'NOK', name: 'Norwegian Krone',  symbol: 'kr', flag: '🇳🇴', dec: 2, rate: 10.55 },
  SEK: { code: 'SEK', name: 'Swedish Krona',    symbol: 'kr', flag: '🇸🇪', dec: 2, rate: 10.42 },
  DKK: { code: 'DKK', name: 'Danish Krone',     symbol: 'kr', flag: '🇩🇰', dec: 2, rate: 6.88 },
  NZD: { code: 'NZD', name: 'New Zealand Dollar',symbol:'NZ$',flag: '🇳🇿', dec: 2, rate: 1.63 },
  ZAR: { code: 'ZAR', name: 'South African Rand',symbol:'R',  flag: '🇿🇦', dec: 2, rate: 18.63 },
  AED: { code: 'AED', name: 'UAE Dirham',       symbol: 'د.إ',flag: '🇦🇪', dec: 2, rate: 3.67 },
  SAR: { code: 'SAR', name: 'Saudi Riyal',      symbol: '﷼',  flag: '🇸🇦', dec: 2, rate: 3.75 },
  TRY: { code: 'TRY', name: 'Turkish Lira',     symbol: '₺',  flag: '🇹🇷', dec: 2, rate: 32.1 },
  PLN: { code: 'PLN', name: 'Polish Zloty',     symbol: 'zł', flag: '🇵🇱', dec: 2, rate: 3.96 },
  THB: { code: 'THB', name: 'Thai Baht',        symbol: '฿',  flag: '🇹🇭', dec: 2, rate: 35.1 },
  MAD: { code: 'MAD', name: 'Moroccan Dirham',  symbol: 'MAD',flag: '🇲🇦', dec: 2, rate: 9.97 },
  DZD: { code: 'DZD', name: 'Algerian Dinar',   symbol: 'DA', flag: '🇩🇿', dec: 2, rate: 134.5 },
  TND: { code: 'TND', name: 'Tunisian Dinar',   symbol: 'DT', flag: '🇹🇳', dec: 3, rate: 3.11 },
};

function convertCurrency(amount, fromCode, toCode) {
  if (fromCode === toCode) return amount;
  const from = CURRENCIES[fromCode];
  const to   = CURRENCIES[toCode];
  if (!from || !to) return amount;
  const usd = amount / from.rate;
  return usd * to.rate;
}

function formatCurrency(amount, code) {
  const c = CURRENCIES[code] || CURRENCIES['USD'];
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: code,
    minimumFractionDigits: c.dec, maximumFractionDigits: c.dec
  }).format(amount);
}

// ─── DEFAULT CATEGORIES ───────────────────────────────────────────────────────
const DEFAULT_CATEGORIES = [
  // Expense
  { id: 'cat-food',       name: 'Food & Dining',    type: 'expense', icon: '🍽️',  color: '#FF6B6B' },
  { id: 'cat-transport',  name: 'Transport',         type: 'expense', icon: '🚗',  color: '#4ECDC4' },
  { id: 'cat-housing',    name: 'Housing & Rent',    type: 'expense', icon: '🏠',  color: '#45B7D1' },
  { id: 'cat-utilities',  name: 'Utilities',         type: 'expense', icon: '⚡',  color: '#FFA500' },
  { id: 'cat-shopping',   name: 'Shopping',          type: 'expense', icon: '🛍️',  color: '#A78BFA' },
  { id: 'cat-health',     name: 'Health & Medical',  type: 'expense', icon: '🏥',  color: '#F472B6' },
  { id: 'cat-entertain',  name: 'Entertainment',     type: 'expense', icon: '🎬',  color: '#FB923C' },
  { id: 'cat-education',  name: 'Education',         type: 'expense', icon: '📚',  color: '#34D399' },
  { id: 'cat-personal',   name: 'Personal Care',     type: 'expense', icon: '💄',  color: '#F9A8D4' },
  { id: 'cat-travel',     name: 'Travel',            type: 'expense', icon: '✈️',  color: '#60A5FA' },
  { id: 'cat-insurance',  name: 'Insurance',         type: 'expense', icon: '🛡️',  color: '#6B7280' },
  { id: 'cat-invest-out', name: 'Investments',       type: 'expense', icon: '📈',  color: '#10B981' },
  { id: 'cat-other-exp',  name: 'Other Expense',     type: 'expense', icon: '💸',  color: '#9CA3AF' },
  // Income
  { id: 'cat-salary',     name: 'Salary',            type: 'income',  icon: '💼',  color: '#22C55E' },
  { id: 'cat-freelance',  name: 'Freelance',         type: 'income',  icon: '💻',  color: '#3B82F6' },
  { id: 'cat-invest-in',  name: 'Investment Return', type: 'income',  icon: '📊',  color: '#F59E0B' },
  { id: 'cat-gift',       name: 'Gift',              type: 'income',  icon: '🎁',  color: '#EC4899' },
  { id: 'cat-rental',     name: 'Rental Income',     type: 'income',  icon: '🏘️',  color: '#8B5CF6' },
  { id: 'cat-other-inc',  name: 'Other Income',      type: 'income',  icon: '💰',  color: '#14B8A6' },
  // Transfer
  { id: 'cat-transfer',   name: 'Transfer',          type: 'transfer',icon: '↔️',  color: '#6B7280' },
];

const ACCOUNT_TYPES = [
  { value: 'checking',    label: 'Checking Account', icon: '🏦' },
  { value: 'savings',     label: 'Savings Account',  icon: '🐷' },
  { value: 'cash',        label: 'Cash',             icon: '💵' },
  { value: 'credit_card', label: 'Credit Card',      icon: '💳' },
  { value: 'investment',  label: 'Investment',       icon: '📈' },
  { value: 'other',       label: 'Other',            icon: '🏧' },
];

const RECURRENCE_TYPES = [
  { value: 'daily',     label: 'Daily' },
  { value: 'weekly',    label: 'Weekly' },
  { value: 'biweekly',  label: 'Bi-Weekly' },
  { value: 'monthly',   label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly',    label: 'Yearly' },
];

const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' });
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

function addNextDueDate(rule) {
  const d = new Date(rule.nextDueDate + 'T00:00:00');
  switch(rule.frequency) {
    case 'daily':     d.setDate(d.getDate() + 1); break;
    case 'weekly':    d.setDate(d.getDate() + 7); break;
    case 'biweekly':  d.setDate(d.getDate() + 14); break;
    case 'monthly':   d.setMonth(d.getMonth() + 1); break;
    case 'quarterly': d.setMonth(d.getMonth() + 3); break;
    case 'yearly':    d.setFullYear(d.getFullYear() + 1); break;
  }
  return d.toISOString().slice(0, 10);
}
