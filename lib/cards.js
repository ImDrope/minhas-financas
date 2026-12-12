import { MAX_CENTS, MAX_RECORDS, categoryMatchesType, validMonth, validDate, today, shiftMonth } from './finance.js';

const issue = (message, code = 'invalid') => Object.assign(new Error(message), { code });
export function parseMonthInput(input) {
  const match = /^(\d{1,2})[/.\-](\d{4})$/.exec(String(input).trim());
  if (!match) return null;
  const month = `${match[2]}-${match[1].padStart(2, '0')}`;
  return validMonth(month) ? month : null;
}
export const monthInput = (month) => `${month.slice(5)}/${month.slice(0, 4)}`;
export function installmentMonth(purchase, number) { return shiftMonth(purchase.firstMonth, number - 1); }
export function installmentAmount(purchase, number) {
  return Math.floor(purchase.cents / purchase.installments) + (number <= purchase.cents % purchase.installments ? 1 : 0);
}
export function validatePurchase(input) {
  const errors = {};
  if (!Number.isSafeInteger(input.cents) || input.cents <= 0 || input.cents > MAX_CENTS) errors.amount = 'Informe o valor total da compra, maior que zero.';
  if (typeof input.description !== 'string' || !input.description.trim()) errors.description = 'Informe uma descrição para reconhecer a compra.';
  else if (input.description.length > 160) errors.description = 'Use até 160 caracteres na descrição.';
  if (!categoryMatchesType(input.category, 'expense')) errors.category = 'Escolha uma categoria para esta compra.';
  if (!Number.isSafeInteger(input.installments) || input.installments < 1 || input.installments > MAX_RECORDS) errors.installments = 'Informe uma quantidade inteira de 1 a 10.000 parcelas.';
  else if (!errors.amount && input.cents < input.installments) errors.installments = 'Cada parcela precisa ter pelo menos R$ 0,01. Reduza a quantidade.';
  if (!validMonth(input.firstMonth)) errors.firstMonth = 'Informe o mês da primeira parcela como 11/2026.';
  else if (!errors.installments && !validMonth(installmentMonth(input, input.installments))) errors.firstMonth = 'A última parcela deve terminar até dezembro de 9999.';
  if (typeof input.note !== 'string' || input.note.length > 500) errors.note = 'Use até 500 caracteres na observação.';
  return errors;
}
export function invoice(purchases, month) {
  const items = [];
  if (!validMonth(month)) throw issue('Escolha um mês válido.');
  for (const purchase of purchases) {
    const number = (Number(month.slice(0, 4)) - Number(purchase.firstMonth.slice(0, 4))) * 12 + Number(month.slice(5)) - Number(purchase.firstMonth.slice(5)) + 1;
    if (number < 1 || number > purchase.installments) continue;
    items.push({ purchase, number, month, cents: installmentAmount(purchase, number), settlement: purchase.settled.find((item) => item.number === number) || null });
  }
  items.sort((a, b) => b.purchase.updatedAt.localeCompare(a.purchase.updatedAt) || a.purchase.id.localeCompare(b.purchase.id));
  const total = items.reduce((sum, item) => sum + item.cents, 0);
  const paid = items.reduce((sum, item) => sum + (item.settlement ? item.cents : 0), 0);
  return { items, total, paid, pending: total - paid };
}
export function paidCardRecords(purchases) {
  return purchases.flatMap((purchase) => purchase.settled.map((settlement) => ({
    id: `card:${purchase.id}:${settlement.number}`, cardPurchaseId: purchase.id, invoiceMonth: installmentMonth(purchase, settlement.number),
    type: 'expense', cents: installmentAmount(purchase, settlement.number), description: `${purchase.description} · ${settlement.number}/${purchase.installments}`,
    category: purchase.category, date: settlement.date, note: purchase.note, updatedAt: settlement.updatedAt
  })));
}
export function settleInvoice(purchases, month, date, timestamp = new Date().toISOString()) {
  if (!validDate(date) || date > today()) throw issue('Informe a data em que a fatura foi paga, até hoje.');
  const pending = invoice(purchases, month).items.filter((item) => !item.settlement);
  if (!pending.length) throw issue('Esta fatura já está paga ou não tem parcelas pendentes. Confira a tela atualizada.', 'conflict');
  const numbers = new Map(pending.map((item) => [item.purchase.id, item.number]));
  return purchases.map((purchase) => numbers.has(purchase.id) ? { ...purchase, updatedAt: timestamp, settled: [...purchase.settled, { number: numbers.get(purchase.id), date, updatedAt: timestamp }].sort((a, b) => a.number - b.number) } : purchase);
}
export function reopenInvoice(purchases, month, timestamp = new Date().toISOString()) {
  const paid = invoice(purchases, month).items.filter((item) => item.settlement);
  if (!paid.length) throw issue('Esta fatura não tem parcelas pagas para reabrir.', 'conflict');
  const numbers = new Map(paid.map((item) => [item.purchase.id, item.number]));
  return purchases.map((purchase) => numbers.has(purchase.id) ? { ...purchase, updatedAt: timestamp, settled: purchase.settled.filter((item) => item.number !== numbers.get(purchase.id)) } : purchase);
}
export function assertPurchaseEditable(purchase) {
  if (purchase.settled.length) throw issue('Esta compra tem parcelas pagas. Reabra as faturas correspondentes antes de editar ou excluir a compra.');
}
export function savePurchase(purchases, purchase) {
  if (Object.keys(validatePurchase(purchase)).length) throw issue('Confira os campos da compra antes de salvar.');
  const current = purchases.find((item) => item.id === purchase.id);
  if (current) assertPurchaseEditable(current);
  if (purchase.settled.length) throw issue('Uma compra nova ou editada não pode criar pagamentos.');
  return current ? purchases.map((item) => item.id === purchase.id ? purchase : item) : [...purchases, purchase];
}
