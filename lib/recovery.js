import { StorageIssue } from './store.js';
import { assertPurchaseEditable } from './cards.js';

export function moveToDeleted(snapshot, record, deletedAt = new Date().toISOString()) {
  const current = snapshot.records.find((item) => item.id === record.id);
  if (!current || current.updatedAt !== record.updatedAt) throw new StorageIssue('Este lançamento mudou em outra aba. Feche e confira o registro atualizado antes de excluir.', 'conflict');
  return { records: snapshot.records.filter((item) => item.id !== record.id), deletedRecords: [{ ...current, deletedAt }, ...snapshot.deletedRecords] };
}
export function restoreDeleted(snapshot, id) {
  const deleted = snapshot.deletedRecords.find((item) => item.id === id);
  if (!deleted || snapshot.records.some((item) => item.id === id)) throw new StorageIssue('Este lançamento já foi restaurado ou removido em outra aba. Confira a lista atualizada.', 'conflict');
  const { deletedAt, ...record } = deleted;
  record.updatedAt = new Date().toISOString();
  return { record, records: [...snapshot.records, record], deletedRecords: snapshot.deletedRecords.filter((item) => item.id !== id) };
}
export function movePurchaseToDeleted(snapshot, purchase, deletedAt = new Date().toISOString()) {
  const current = snapshot.purchases.find((item) => item.id === purchase.id);
  if (!current || current.updatedAt !== purchase.updatedAt) throw new StorageIssue('Esta compra mudou em outra aba. Feche e confira os dados atualizados.', 'conflict');
  assertPurchaseEditable(current);
  return { purchases: snapshot.purchases.filter((item) => item.id !== purchase.id), deletedPurchases: [{ ...current, deletedAt }, ...snapshot.deletedPurchases] };
}
export function restoreDeletedPurchase(snapshot, id) {
  const purchase = snapshot.deletedPurchases.find((item) => item.id === id);
  if (!purchase || snapshot.purchases.some((item) => item.id === id)) throw new StorageIssue('Esta compra já foi recuperada ou removida. Confira a lista atualizada.', 'conflict');
  const { deletedAt, ...restored } = purchase;
  restored.updatedAt = new Date().toISOString();
  return { purchase: restored, purchases: [...snapshot.purchases, restored], deletedPurchases: snapshot.deletedPurchases.filter((item) => item.id !== id) };
}
