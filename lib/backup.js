import { MAX_RECORDS, normalizeSnapshot, snapshotSize } from './store.js';

export const MAX_BACKUP_BYTES = 32 * 1024 * 1024;
export function parseBackup(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_BACKUP_BYTES) throw new Error('Escolha uma cópia JSON de até 32 MB.');
  try { return normalizeSnapshot(JSON.parse(text.replace(/^\uFEFF/, ''))); }
  catch (error) {
    if (error.code === 'limit') throw error;
    throw new Error('Esta cópia é inválida ou usa uma versão não suportada. Escolha um JSON exportado pelo aplicativo. Nenhum dado foi alterado.');
  }
}
export function planImport(current, backup) {
  const local = normalizeSnapshot(current), incoming = normalizeSnapshot(backup);
  const collections = ['records', 'deletedRecords', 'purchases', 'deletedPurchases'];
  const existing = new Map(collections.flatMap((key) => local[key].map((record) => [record.id, { record, collection: key }])));
  const additions = Object.fromEntries(collections.map((key) => [key, []]));
  let duplicates = 0, conflicts = 0;
  for (const key of collections) {
    for (const record of incoming[key]) {
      const present = existing.get(record.id);
      if (present) {
        if (present.collection === key && JSON.stringify(present.record) === JSON.stringify(record)) duplicates++;
        else conflicts++;
      } else additions[key].push(record);
    }
  }
  const merged = Object.fromEntries(collections.map((key) => [key, [...local[key], ...additions[key]]]));
  if (snapshotSize(merged) > MAX_RECORDS) throw new Error('Esta cópia ultrapassaria o limite de 10.000 lançamentos e parcelas, incluindo excluídos. Seus dados foram preservados.');
  return { revision: local.revision, ...merged, addedRecords: additions.records, added: additions.records.length, addedDeleted: additions.deletedRecords.length, addedPurchases: additions.purchases, addedCards: additions.purchases.length, addedDeletedCards: additions.deletedPurchases.length, duplicates, conflicts };
}
