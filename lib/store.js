import { validateRecord, MAX_RECORDS, validDate, today } from './finance.js';
import { validatePurchase } from './cards.js';
export const STORAGE_KEY = 'minhas-financas:v1';
export { MAX_RECORDS } from './finance.js';
export class StorageIssue extends Error { constructor(message, code) { super(message); this.code = code; } }
export const emptySnapshot = () => ({ version: 3, revision: '', records: [], deletedRecords: [], purchases: [], deletedPurchases: [] });
const validTimestamp = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
function normalizeRecord(record, deleted = false) {
  if (!record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id.trim() || record.id.length > 128 || typeof record.description !== 'string' || record.description.length > 160 || (record.note !== undefined && typeof record.note !== 'string') || !validTimestamp(record.updatedAt) || Object.keys(validateRecord(record)).length) throw new Error('record');
  const normalized = { id: record.id, type: record.type, description: record.description, category: record.category, cents: record.cents, date: record.date, note: record.note || '', updatedAt: record.updatedAt };
  if (deleted) {
    if (!validTimestamp(record.deletedAt)) throw new Error('deleted-record');
    normalized.deletedAt = record.deletedAt;
  }
  return normalized;
}
function normalizePurchase(purchase, deleted = false) {
  if (!purchase || typeof purchase !== 'object' || typeof purchase.id !== 'string' || !purchase.id.trim() || purchase.id.length > 128 || !validTimestamp(purchase.updatedAt) || !Array.isArray(purchase.settled) || Object.keys(validatePurchase(purchase)).length) throw new Error('purchase');
  const seen = new Set();
  const settled = purchase.settled.map((item) => {
    if (!item || !Number.isSafeInteger(item.number) || item.number < 1 || item.number > purchase.installments || seen.has(item.number) || !validDate(item.date) || item.date > today() || !validTimestamp(item.updatedAt)) throw new Error('settlement');
    seen.add(item.number);
    return { number: item.number, date: item.date, updatedAt: item.updatedAt };
  }).sort((a, b) => a.number - b.number);
  const normalized = { id: purchase.id, description: purchase.description, category: purchase.category, cents: purchase.cents, installments: purchase.installments, firstMonth: purchase.firstMonth, note: purchase.note, updatedAt: purchase.updatedAt, settled };
  if (deleted) {
    if (!validTimestamp(purchase.deletedAt) || settled.length) throw new Error('deleted-purchase');
    normalized.deletedAt = purchase.deletedAt;
  }
  return normalized;
}
export const snapshotSize = (value) => value.records.length + value.deletedRecords.length + [...value.purchases, ...value.deletedPurchases].reduce((sum, purchase) => sum + purchase.installments, 0);
export function normalizeSnapshot(value) {
  if (!value || ![1, 2, 3].includes(value.version) || typeof value.revision !== 'string' || !Array.isArray(value.records) || (value.version >= 2 && !Array.isArray(value.deletedRecords)) || (value.version === 3 && (!Array.isArray(value.purchases) || !Array.isArray(value.deletedPurchases)))) throw new Error('schema');
  if (value.records.length + (value.version >= 2 ? value.deletedRecords.length : 0) > MAX_RECORDS) throw new StorageIssue('O limite é de 10.000 lançamentos e parcelas, incluindo os excluídos. Exporte uma cópia antes de liberar espaço em Lançamentos excluídos.', 'limit');
  const records = value.records.map((record) => normalizeRecord(record));
  const deletedRecords = (value.version >= 2 ? value.deletedRecords : []).map((record) => normalizeRecord(record, true));
  const purchases = (value.version === 3 ? value.purchases : []).map((purchase) => normalizePurchase(purchase));
  const deletedPurchases = (value.version === 3 ? value.deletedPurchases : []).map((purchase) => normalizePurchase(purchase, true));
  const normalized = { version: 3, revision: value.revision, records, deletedRecords, purchases, deletedPurchases };
  if (snapshotSize(normalized) > MAX_RECORDS) throw new StorageIssue('O limite é de 10.000 lançamentos e parcelas, incluindo os excluídos. Exporte uma cópia antes de liberar espaço em Lançamentos excluídos.', 'limit');
  const ids = new Set();
  for (const record of [...records, ...deletedRecords, ...purchases, ...deletedPurchases]) {
    if (ids.has(record.id)) throw new Error('duplicate-id');
    ids.add(record.id);
  }
  return normalized;
}
export function createStore(storage) {
  function read() {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return emptySnapshot();
      return normalizeSnapshot(JSON.parse(raw));
    } catch {
      throw new StorageIssue('Não foi possível ler seus dados neste navegador. Os dados existentes foram preservados. Tente reabrir o aplicativo ou consulte as opções para exportar o arquivo original.', 'read');
    }
  }
  function commit(records, expectedRevision, deletedRecords, cards = {}) {
    const current = read();
    if (current.revision !== expectedRevision) throw new StorageIssue('Os dados mudaram em outra aba. Confira as informações atualizadas e tente salvar novamente.', 'conflict');
    let value;
    try { value = normalizeSnapshot({ version: 3, revision: crypto.randomUUID(), records, deletedRecords: deletedRecords ?? current.deletedRecords, purchases: cards.purchases ?? current.purchases, deletedPurchases: cards.deletedPurchases ?? current.deletedPurchases }); }
    catch (error) { if (error.code === 'limit') throw error; throw new StorageIssue('O lançamento contém informações inválidas. Confira os campos antes de salvar.', 'invalid'); }
    try { storage.setItem(STORAGE_KEY, JSON.stringify(value)); }
    catch { throw new StorageIssue('Não foi possível salvar no navegador. Verifique o espaço disponível ou as permissões de armazenamento e tente novamente.', 'write'); }
    return value;
  }
  return { read, commit, raw: () => storage.getItem(STORAGE_KEY) };
}
