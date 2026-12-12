export const MAX_CENTS = 99_999_999_999;
export const MAX_RECORDS = 10000;
export const CATEGORIES = Object.freeze([
  { id: 'alimentacao', name: 'Alimentação', icon: 'basket' },
  { id: 'moradia', name: 'Moradia', icon: 'house' },
  { id: 'transporte', name: 'Transporte', icon: 'car' },
  { id: 'compras', name: 'Compras', icon: 'bag' },
  { id: 'saude', name: 'Saúde', icon: 'heart' },
  { id: 'lazer', name: 'Lazer', icon: 'spark' },
  { id: 'contas', name: 'Contas', icon: 'receipt' },
  { id: 'outros', name: 'Outros', icon: 'grid' }
]);
export const INCOME_CATEGORY = { id: 'recebimentos', name: 'Recebimentos', icon: 'wallet' };
export function category(id) { return CATEGORIES.find((item) => item.id === id) || (id === 'recebimentos' ? INCOME_CATEGORY : CATEGORIES.at(-1)); }
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function money(cents) { return currency.format(cents / 100).replace(/\u00a0/g, ' '); }
export function signedMoney(record) { return `${record.type === 'income' ? '+' : '−'} ${money(record.cents)}`; }
export function today(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
export function currentMonth() { return today().slice(0, 7); }
export function validMonth(value) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && Number(value.slice(0, 4)) >= 1900 && Number(value.slice(0, 4)) <= 9999; }
export function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !validMonth(value.slice(0, 7))) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}
export function parseDateInput(input) {
  const value = String(input).trim();
  const parts = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(value) || /^(\d{2})(\d{2})(\d{4})$/.exec(value);
  if (!parts) return null;
  const result = `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}`;
  return validDate(result) ? result : null;
}
export function categoryMatchesType(id, type) {
  if (type === 'all') return CATEGORIES.some((item) => item.id === id) || id === INCOME_CATEGORY.id;
  if (type === 'income') return id === INCOME_CATEGORY.id || id === 'outros';
  return type === 'expense' && CATEGORIES.some((item) => item.id === id);
}
export function monthLabel(value, short = false) {
  const [year, month] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('pt-BR', { month: short ? 'short' : 'long', ...(short ? {} : { year: 'numeric' }) }).format(new Date(year, month - 1, 1, 12)).replace('.', '');
}
export function dateLabel(value) { return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(new Date(`${value}T12:00:00`)).replace('.', ''); }
export function shiftMonth(value, delta) { const [year, month] = value.split('-').map(Number); return today(new Date(year, month - 1 + delta, 1, 12)).slice(0, 7); }
export function parseAmount(input) {
  const value = String(input).trim().replace(/^R\$\s*/, '');
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.replaceAll('.', '').split(',');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= MAX_CENTS ? cents : null;
}
export function amountInput(cents) { return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`; }
export function normalizeSearch(text) { return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR'); }
export function validateRecord(input) {
  const errors = {};
  if (!['income', 'expense'].includes(input.type)) errors.type = 'Escolha entrada ou saída.';
  if (!input.description?.trim()) errors.description = 'Informe uma descrição para reconhecer este lançamento.';
  else if (input.description.trim().length > 160) errors.description = 'Use até 160 caracteres na descrição.';
  if (!Number.isSafeInteger(input.cents) || input.cents <= 0 || input.cents > MAX_CENTS) errors.amount = 'Informe um valor maior que zero, como 150,00.';
  if (!validDate(input.date)) errors.date = 'Informe uma data válida no formato dia/mês/ano.';
  else if (input.date > today()) errors.date = 'Use hoje ou uma data anterior para uma movimentação já realizada.';
  if (!categoryMatchesType(input.category, input.type)) errors.category = 'Escolha uma categoria para este lançamento.';
  if ((input.note || '').length > 500) errors.note = 'Use até 500 caracteres na observação.';
  return errors;
}
export function monthRecords(records, month) { return records.filter((record) => record.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)); }
export function totals(records, month) {
  const selected = month ? monthRecords(records, month) : records;
  let income = 0, expense = 0;
  for (const record of selected) { if (record.type === 'income') income += record.cents; else expense += record.cents; }
  if (![income, expense, income - expense].every(Number.isSafeInteger)) throw new Error('O total ultrapassa o limite de precisão.');
  return { income, expense, balance: income - expense, count: selected.length };
}
export function categoryTotals(records, month) {
  const amounts = new Map(CATEGORIES.map((item) => [item.id, 0]));
  for (const record of records) if (record.type === 'expense' && record.date.startsWith(month)) amounts.set(record.category, (amounts.get(record.category) || 0) + record.cents);
  return CATEGORIES.map((item) => ({ ...item, cents: amounts.get(item.id) }));
}
export function breakdown(records, month) {
  const items = categoryTotals(records, month).filter((item) => item.cents > 0).sort((a, b) => b.cents - a.cents);
  const total = items.reduce((sum, item) => sum + item.cents, 0);
  return items.map((item) => ({ ...item, percentage: total ? item.cents / total * 100 : 0 }));
}
export function monthlySeries(records, endingMonth) { return Array.from({ length: 6 }, (_, index) => { const month = shiftMonth(endingMonth, index - 5); return { month, ...totals(records, month) }; }); }
export function demoRecords(month = currentMonth()) {
  const samples = [
    ['Salário', 'income', 'recebimentos', 680000, 3],
    ['Aluguel', 'expense', 'moradia', 125000, 5],
    ['Supermercado', 'expense', 'alimentacao', 31890, 10],
    ['Transporte do mês', 'expense', 'transporte', 9280, 8],
    ['Cinema e jantar', 'expense', 'lazer', 13800, 12],
    ['Café da manhã', 'expense', 'alimentacao', 3250, 15],
    ['Internet e energia', 'expense', 'contas', 19780, 6],
    ['Consulta médica', 'expense', 'saude', 16000, 9],
    ['Compras para casa', 'expense', 'compras', 22800, 14]
  ];
  let id = 0;
  const records = [];
  for (let offset = -5; offset <= 0; offset++) {
    const at = shiftMonth(month, offset);
    for (const [description, type, cat, base, day] of samples) {
      const date = `${at}-${String(Math.min(day, at === currentMonth() ? new Date().getDate() : day)).padStart(2, '0')}`;
      records.push({ id: `demo-${id++}`, description, type, category: cat, cents: offset === 0 ? base : Math.round(base * (1 + offset * (type === 'income' ? 0.015 : 0.055))), date, note: '', updatedAt: `${date}T12:00:00.000Z` });
    }
  }
  return records;
}
