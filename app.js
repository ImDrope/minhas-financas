import { CATEGORIES, INCOME_CATEGORY, category, money, signedMoney, today, currentMonth, validMonth, monthLabel, dateLabel, shiftMonth, parseAmount, amountInput, normalizeSearch, validateRecord, monthRecords, totals, categoryTotals, breakdown, monthlySeries, demoRecords, parseDateInput, categoryMatchesType } from './lib/finance.js';
import { donutGraphic, percentageLabel, percentageDescription } from './lib/charts.js';
import { createStore, STORAGE_KEY, emptySnapshot } from './lib/store.js';
import { MAX_BACKUP_BYTES, parseBackup, planImport } from './lib/backup.js';
import { moveToDeleted, restoreDeleted, restoreDeletedPurchase } from './lib/recovery.js';
import { paidCardRecords } from './lib/cards.js';
import { createCardsUI } from './lib/cards-ui.js';
import { icon, escapeHTML as e, createDialogController, dialogHeader, createDraftGuard, showFieldErrors, appendListItems } from './lib/ui.js';

const main = document.querySelector('#main');
const dialog = createDialogController(document.querySelector('#app-dialog'));
const store = createStore({ getItem: (key) => window.localStorage.getItem(key), setItem: (key, value) => window.localStorage.setItem(key, value) });
let snapshot = emptySnapshot(), storageError = '', demonstration = false;
let selectedMonth = currentMonth(), hiddenValues = false, query = '', typeFilter = 'all', categoryFilter = '', pageSize = 20;
let selectedCardMonth = currentMonth();
let toastTimer, selectedBar = selectedMonth, lastHash = location.hash || '#resumo';
const amount = (cents) => hiddenValues ? '••••' : money(cents);
const records = () => demonstration ? demoRecords() : [...snapshot.records, ...paidCardRecords(snapshot.purchases)];
const typeName = (type) => type === 'income' ? 'Entrada' : 'Saída';
const route = () => location.hash.slice(1).split('?')[0] || 'resumo';
const showCards = (month) => { if (!validMonth(month)) return; selectedCardMonth = month; if (route() !== 'cartoes') location.hash = 'cartoes'; else render(); };
const cards = createCardsUI({ dialog, notify, snapshot: () => snapshot, month: () => selectedCardMonth, hidden: () => hiddenValues, demo: () => demonstration, storageError: () => storageError, show: showCards, save: (purchases, deletedPurchases, revision) => persist(snapshot.records, snapshot.deletedRecords, revision, { purchases, deletedPurchases }) });

function load() { try { snapshot = store.read(); storageError = ''; } catch (error) { storageError = error.message; } }
function notify(text) {
  const toast = document.querySelector('#toast');
  clearTimeout(toastTimer); toast.textContent = text; toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4500);
}
async function persist(nextRecords, deletedRecords = snapshot.deletedRecords, expectedRevision = snapshot.revision, nextCards = {}) {
  try {
    const commit = () => store.commit(nextRecords, expectedRevision, deletedRecords, nextCards);
    snapshot = navigator.locks ? await navigator.locks.request(`${STORAGE_KEY}:write`, commit) : commit();
    storageError = ''; render(); return true;
  }
  catch (error) { if (error.code === 'conflict') { load(); render(); } throw error; }
}
function actionButton(action, text, iconName = 'plus', className = 'button button-primary', extra = '') { return `<button type="button" class="${className}" data-action="${action}" ${extra}>${icon(iconName)}<span>${e(text)}</span></button>`; }
function privacyControl() {
  const label = `${hiddenValues ? 'Mostrar' : 'Ocultar'} valores`;
  return `<button type="button" class="icon-button subtle" data-action="privacy" aria-pressed="${hiddenValues}" aria-label="${label}" title="${label}">${icon(hiddenValues ? 'eyeoff' : 'eye')}</button>`;
}
function monthControl() {
  const page = route(), month = page === 'cartoes' ? selectedCardMonth : selectedMonth;
  return `<div class="page-heading"><div><p class="eyebrow">${({ resumo: 'Visão geral', historico: 'Seu dia a dia', cartoes: 'Faturas e parcelas', analises: 'Seu dinheiro em perspectiva' })[page]}</p><h1>${({ resumo: 'Resumo do mês', historico: 'Histórico', cartoes: 'Cartões', analises: 'Análises' })[page]}</h1></div><div class="heading-actions"><button type="button" class="month-trigger" data-action="month" aria-label="Selecionar período, ${e(monthLabel(month))}">${icon('calendar')}<span>${e(monthLabel(month, true))} <span class="month-year">${month.slice(0, 4)}</span></span>${icon('chevron', 'tiny')}</button>${page !== 'resumo' ? privacyControl() : ''}</div></div>`;
}
function emptyState(title = 'Seu mês começa aqui', text = 'Registre sua primeira movimentação para acompanhar o que entra e o que sai.', withDemo = false) {
  return `<div class="empty-state"><span class="empty-icon">${icon('wallet')}</span><h3>${e(title)}</h3><p>${e(text)}</p>${actionButton('create', 'Registrar movimentação')}${withDemo ? '<button type="button" class="text-button" data-action="demo">Conhecer com dados de demonstração ' + icon('arrow') + '</button>' : ''}</div>`;
}
function transactionList(items) {
  return `<ul class="transaction-list">${items.map((record) => `<li><button type="button" class="transaction" data-action="detail" data-id="${e(record.id)}" aria-label="${e(record.description)}, ${typeName(record.type)}, ${hiddenValues ? 'valor oculto' : e(signedMoney(record))}, ${e(dateLabel(record.date))}"><span class="transaction-icon ${record.type === 'income' ? 'is-income' : ''}">${icon(category(record.category).icon)}</span><span class="transaction-copy"><span class="transaction-name">${e(record.description)}</span><span class="transaction-meta">${typeName(record.type)} · ${e(category(record.category).name)}</span></span><span class="transaction-values"><span class="transaction-money ${record.type === 'income' ? 'income-value' : ''}">${hiddenValues ? '••••' : e(signedMoney(record))}</span><span class="transaction-date">${e(dateLabel(record.date))}</span></span></button></li>`).join('')}</ul>`;
}
function summaryPage() {
  const data = records(), total = totals(data, selectedMonth), selected = monthRecords(data, selectedMonth);
  return `${monthControl()}
    <section class="balance-section" aria-label="Resumo financeiro do mês">
      <div class="balance-caption"><span>Saldo do mês</span>${privacyControl()}</div>
      <div class="balance-value ${hiddenValues ? 'masked' : ''}" data-testid="balance">${amount(total.balance)}</div>
      <p class="balance-note">Entradas menos saídas do período</p>
      <div class="summary-totals"><div><span class="total-label">${icon('down')} Entradas</span><span class="total-number" data-testid="income">${hiddenValues ? '••••' : '+ ' + money(total.income)}</span></div><div><span class="total-label">${icon('up')} Saídas</span><span class="total-number" data-testid="expense">${hiddenValues ? '••••' : '− ' + money(total.expense)}</span></div></div>
      <div class="record-actions">${actionButton('income', 'Registrar entrada', 'down', 'button button-secondary')}${actionButton('expense', 'Registrar saída', 'up')}</div>${actionButton('card-create', 'Compra no cartão', 'card', 'text-button full-width credit-entry')}
    </section>
    <section class="category-section" aria-labelledby="categories-title"><div class="section-heading"><h2 id="categories-title">Categorias</h2><span class="section-note">Saídas de ${e(monthLabel(selectedMonth, true))}</span></div><div class="category-grid">${categoryTotals(data, selectedMonth).map((item) => `<button type="button" class="category-tile" data-action="category" data-category="${item.id}" aria-label="Consultar gastos de ${item.name}, ${hiddenValues ? 'valor oculto' : e(money(item.cents))}">${icon(item.icon)}<span>${item.name}</span><strong class="category-total">${amount(item.cents)}</strong></button>`).join('')}</div></section>
    <section class="recent-section" aria-labelledby="recent-title"><div class="section-heading"><h2 id="recent-title">Últimos lançamentos</h2><a class="text-link" href="#historico">Ver todos ${icon('arrow')}</a></div>${selected.length ? transactionList(selected.slice(0, 4)) : emptyState(undefined, undefined, !snapshot.records.length && !demonstration)}</section>
    ${selected.length ? `<a href="#analises" class="analysis-callout"><span class="callout-icon">${icon('chart')}</span><span><strong>Um olhar para o seu mês</strong><span>Veja seus gastos por categoria</span></span>${icon('arrow')}</a>` : ''}
    <p class="local-note">${icon('check')} ${demonstration ? 'Exemplos fictícios. Seus dados continuam separados.' : 'Seus registros ficam salvos neste navegador.'}</p>`;
}
function filteredHistory() {
  let items = monthRecords(records(), selectedMonth);
  const allCount = items.length;
  if (typeFilter !== 'all') items = items.filter((record) => record.type === typeFilter);
  if (categoryFilter) items = items.filter((record) => record.category === categoryFilter);
  if (query) { const normalized = normalizeSearch(query.trim()); items = items.filter((record) => normalizeSearch(`${record.description} ${category(record.category).name}`).includes(normalized)); }
  return { items, allCount };
}
function loadMoreHistory(button) {
  const { items } = filteredHistory(), previousSize = pageSize;
  pageSize = Math.min(pageSize + 20, items.length);
  const list = main.querySelector('.transaction-list');
  if (!list) { render(); return; }
  appendListItems(list, transactionList(items.slice(previousSize, pageSize)));
  if (pageSize < items.length) button.querySelector('span').textContent = `Mostrar mais (${items.length - pageSize})`;
  else button.remove();
}
function historyPage() {
  const { items, allCount } = filteredHistory();
  return `${monthControl()}<div class="history-top"><p class="page-description">Cada movimentação, no seu lugar.</p>${actionButton('create', 'Novo', 'plus', 'button button-small button-primary')}</div>
    <div class="search-field">${icon('search')}<label class="sr-only" for="history-search">Buscar lançamentos</label><input id="history-search" type="search" autocomplete="off" placeholder="Buscar descrição ou categoria" value="${e(query)}"><button type="button" data-action="clear-search" class="icon-button" aria-label="Limpar busca" ${!query ? 'hidden' : ''}>${icon('close')}</button></div>
    <div class="filter-tabs" aria-label="Filtrar por tipo">${[['all', 'Todos'], ['income', 'Entradas'], ['expense', 'Saídas']].map(([value, name]) => `<button type="button" data-action="filter" data-filter="${value}" aria-pressed="${typeFilter === value}" class="filter-tab ${typeFilter === value ? 'selected' : ''}">${name}</button>`).join('')}</div>
    ${categoryFilter ? `<button type="button" class="active-filter" data-action="clear-category">${icon(category(categoryFilter).icon)} ${e(category(categoryFilter).name)} ${icon('close')}</button>` : ''}
    <div class="history-count"><span>${items.length} ${items.length === 1 ? 'lançamento' : 'lançamentos'}</span><span>Mais recentes primeiro</span></div>
    ${items.length ? transactionList(items.slice(0, pageSize)) : allCount ? `<div class="empty-state compact-empty">${icon('search')}<h3>Nenhum resultado por aqui</h3><p>Tente outra busca ou remova os filtros.</p><button type="button" class="button button-secondary" data-action="clear-filters">Limpar filtros</button></div>` : emptyState('Nenhum lançamento neste mês', 'Registre uma entrada ou saída, ou escolha outro período.')}
    ${items.length > pageSize ? actionButton('load-more', `Mostrar mais (${items.length - pageSize})`, 'down', 'button button-secondary load-more') : ''}`;
}
function ring(items, total) {
  if (!total || hiddenValues) return `<div class="donut-empty"><div><span>${hiddenValues ? '••••' : 'R$ 0,00'}</span><small>${hiddenValues ? 'Valores ocultos' : 'Sem saídas no período'}</small></div></div>`;
  const graphic = donutGraphic(items, total);
  return `<div class="donut-wrap">${graphic.markup}<div class="donut-center"><small>Total de saídas</small><strong>${amount(total)}</strong></div></div>${graphic.hasSmallSlices ? '<p class="chart-marker-note">Pontos externos indicam parcelas pequenas. Confira os valores na legenda.</p>' : ''}`;
}
function analysisPage() {
  const data = records(), total = totals(data, selectedMonth), categories = breakdown(data, selectedMonth), series = monthlySeries(data, selectedMonth);
  if (!series.some((item) => item.month === selectedBar)) selectedBar = selectedMonth;
  const selected = series.find((item) => item.month === selectedBar);
  const maximum = Math.max(...series.flatMap((item) => [item.income, item.expense]), 1);
  return `${monthControl()}<p class="page-description analysis-description">Entenda o caminho do seu dinheiro.</p>${hiddenValues ? `<div class="visibility-notice"><p>Os valores estão ocultos.</p>${actionButton('privacy', 'Mostrar valores', 'eye', 'button button-secondary')}</div>` : ''}
    <section class="chart-panel" aria-labelledby="category-chart-title"><div class="section-heading"><h2 id="category-chart-title">Gastos por categoria</h2><span class="chart-period">${e(monthLabel(selectedMonth, true))}</span></div>${ring(categories, total.expense)}
      ${categories.length && !hiddenValues ? `<ul class="chart-legend">${categories.map((item, index) => `<li><button type="button" data-action="category" data-category="${item.id}" aria-label="Ver ${e(item.name)}, ${money(item.cents)}, ${percentageDescription(item.percentage)}"><span class="legend-dot chart-tone-${index}"></span><span class="legend-name">${e(item.name)}</span><span class="legend-amount">${amount(item.cents)}</span><span class="legend-percent">${e(percentageLabel(item.percentage))}</span></button></li>`).join('')}</ul>` : `<p class="chart-empty-copy">${hiddenValues ? 'Use Mostrar valores para consultar esta análise.' : 'As categorias aparecem quando você registrar uma saída.'}</p>`}
    </section>
    <section class="chart-panel monthly-panel" aria-labelledby="monthly-title"><div class="section-heading"><h2 id="monthly-title">Entradas e saídas</h2><span class="section-note">Últimos 6 meses</span></div><div class="series-key"><span><i class="income-key"></i>Entradas</span><span><i class="expense-key"></i>Saídas</span></div>
      ${hiddenValues ? '<div class="chart-hidden">Valores ocultos</div>' : `<div class="bar-chart" role="group" aria-label="Comparação mensal de entradas e saídas"><div class="chart-grid" aria-hidden="true"><span>${compactMoney(maximum)}</span><span>${compactMoney(Math.round(maximum / 2))}</span><span>0</span></div><div class="bar-columns">${series.map((item) => `<button type="button" class="bar-column ${item.month === selectedBar ? 'active' : ''}" data-action="bar" data-month="${item.month}" aria-pressed="${item.month === selectedBar}" aria-label="${e(monthLabel(item.month))}: entradas ${money(item.income)}, saídas ${money(item.expense)}"><span class="bar-pair"><span class="chart-bar income-bar" style="height:${item.income / maximum * 100}%"></span><span class="chart-bar expense-bar" style="height:${item.expense / maximum * 100}%"></span></span><span class="bar-label">${monthLabel(item.month, true)}</span></button>`).join('')}</div></div>
      <div class="bar-detail" aria-live="polite"><span class="bar-detail-month">${monthLabel(selected.month)}</span><span>Entradas <strong>+ ${amount(selected.income)}</strong></span><span>Saídas <strong>− ${amount(selected.expense)}</strong></span></div>`}
    </section><p class="local-note">${icon('info')} Os gráficos usam os mesmos lançamentos do histórico.</p>`;
}
function compactMoney(cents) { return new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(cents / 100); }
function render() {
  const page = route();
  document.querySelector('#demo-banner').hidden = !demonstration;
  const banner = document.querySelector('#storage-error'); banner.hidden = !storageError; banner.textContent = storageError;
  const recovery = document.querySelector('#recovery-banner');
  const latestDeleted = [...snapshot.deletedRecords, ...snapshot.deletedPurchases].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt))[0];
  recovery.hidden = !latestDeleted || demonstration || Boolean(storageError);
  recovery.innerHTML = latestDeleted ? `<div><p>Lançamento excluído</p><span>${e(latestDeleted.description)}</span></div>${actionButton('restore', 'Desfazer', 'undo', 'button button-small button-secondary', `data-id="${e(latestDeleted.id)}"`)}<p id="undo-error" role="alert" hidden></p>` : '';
  main.innerHTML = page === 'resumo' ? summaryPage() : page === 'historico' ? historyPage() : page === 'cartoes' ? monthControl() + cards.page() : page === 'analises' ? analysisPage() : `<div class="empty-state"><h1>Página não encontrada</h1><p>Volte ao resumo para continuar.</p><a href="#resumo" class="button button-primary">Ir ao resumo</a></div>`;
  main.setAttribute('aria-busy', 'false');
  document.title = `${({ resumo: 'Resumo', historico: 'Histórico', cartoes: 'Cartões', analises: 'Análises' })[page] || 'Página não encontrada'} · Minhas finanças`;
  document.querySelectorAll('.bottom-nav a').forEach((link) => { const active = link.dataset.page === page; link.classList.toggle('active', active); if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); });
}
function openMonth() {
  const future = route() === 'cartoes', selected = future ? selectedCardMonth : selectedMonth;
  const choose = (month) => { if (future) { dialog.close(true); showCards(month); notify(`Fatura: ${monthLabel(month)}.`); } else changeMonth(month); };
  let year = Number(selected.slice(0, 4));
  function contents(focusDirection = null) {
    dialog.open(`${dialogHeader(future ? 'Escolher mês da fatura' : 'Escolher período')}<div class="sheet-body"><div class="year-selector"><button type="button" class="icon-button" data-year="-1" aria-label="Ano anterior" ${year <= 1900 ? 'disabled' : ''}>${icon('left')}</button><strong>${year}</strong><button type="button" class="icon-button" data-year="1" aria-label="Próximo ano" ${year >= (future ? 9999 : new Date().getFullYear()) ? 'disabled' : ''}>${icon('right')}</button></div><div class="month-grid">${Array.from({ length: 12 }, (_, index) => { const value = `${year}-${String(index + 1).padStart(2, '0')}`; return `<button type="button" class="month-option ${value === selected ? 'selected' : ''}" data-month-value="${value}" aria-pressed="${value === selected}" ${!future && value > currentMonth() ? 'disabled' : ''}>${monthLabel(value, true)}</button>`; }).join('')}</div><button type="button" class="button button-secondary full-width" data-current-month>Mês atual</button></div>`, { compact: true, initialFocus: focusDirection ? (element) => element.querySelector(`[data-year="${focusDirection}"]:not(:disabled)`) || element.querySelector('[data-year]:not(:disabled)') : null });
    dialog.element.querySelectorAll('[data-year]').forEach((button) => button.addEventListener('click', () => { year += Number(button.dataset.year); contents(button.dataset.year); notify(`Ano ${year}.`); }));
    dialog.element.querySelectorAll('[data-month-value]').forEach((button) => button.addEventListener('click', () => choose(button.dataset.monthValue)));
    dialog.element.querySelector('[data-current-month]').addEventListener('click', () => choose(currentMonth()));
  }
  contents();
}
function changeMonth(month) { if (!validMonth(month)) return; selectedMonth = month; selectedBar = month; pageSize = 20; dialog.close(true); render(); notify(`Período: ${monthLabel(month)}.`); }
function openEditor(type = 'expense', record = null) {
  if (demonstration) { notify('Saia da demonstração para registrar suas movimentações.'); return; }
  if (storageError) { notify('Resolva o acesso ao armazenamento antes de registrar.'); return; }
  let currentType = record?.type || type;
  let pending = false;
  const guard = createDraftGuard(dialog, () => pending);
  const date = record?.date || (selectedMonth === currentMonth() ? today() : `${selectedMonth}-01`);
  dialog.open(`${dialogHeader(record ? 'Editar lançamento' : 'Nova movimentação', 'Um registro simples. Tudo em ordem.')}<form id="record-form" novalidate><div class="sheet-body form-body"><fieldset class="type-selector"><legend class="sr-only">Tipo de movimentação</legend><label><input type="radio" name="type" value="income" ${currentType === 'income' ? 'checked' : ''}>${icon('down')}<span>Entrada</span></label><label><input type="radio" name="type" value="expense" ${currentType === 'expense' ? 'checked' : ''}>${icon('up')}<span>Saída</span></label></fieldset>
    ${!record ? `<div class="credit-form-option" id="credit-form-option" ${currentType !== 'expense' ? 'hidden' : ''}><span>Comprou no cartão de crédito?</span><button type="button" id="use-credit" class="text-button">${icon('card')} À vista ou parcelado</button></div>` : ''}<div class="field amount-field"><label for="amount">Valor</label><div class="amount-input-wrap"><span aria-hidden="true">R$</span><input id="amount" name="amount" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${record ? amountInput(record.cents) : ''}" aria-describedby="amount-error" autofocus></div><p class="field-error" id="amount-error"></p></div>
    <div class="field"><label for="description">Descrição</label><input id="description" name="description" type="text" autocomplete="off" maxlength="160" placeholder="Ex.: supermercado, salário…" value="${e(record?.description || '')}" aria-describedby="description-error"><p class="field-error" id="description-error"></p></div>
    <fieldset class="category-field"><legend>Categoria</legend><div class="category-choices" id="category-choices"></div><p class="field-error" id="category-error" role="status"></p></fieldset>
    <div class="field"><label for="date">Data da movimentação</label><div class="date-input-wrap">${icon('calendar')}<input id="date" name="date" type="text" inputmode="numeric" autocomplete="off" placeholder="dd/mm/aaaa" maxlength="10" value="${date.split('-').reverse().join('/')}" aria-describedby="date-hint date-error"></div><p id="date-hint" class="field-hint">Movimentações já realizadas, até hoje.</p><p class="field-error" id="date-error"></p></div>
    <div class="field"><label for="note">Observação <span class="optional">opcional</span></label><textarea id="note" name="note" rows="2" maxlength="500" placeholder="Algo que você queira lembrar" aria-describedby="note-error">${e(record?.note || '')}</textarea><p class="field-error" id="note-error"></p></div>
    <p id="form-error" class="form-error" role="alert" hidden></p><div id="discard-warning" class="discard-warning" hidden><p>Há alterações não salvas. Quer descartá-las?</p><button type="button" class="button button-secondary" id="keep-editing">Continuar editando</button><button type="button" class="text-button" id="discard-changes">Descartar alterações</button></div></div>
    <footer class="sheet-footer"><button type="button" class="button button-secondary" data-close>Cancelar</button><button type="submit" class="button button-primary" id="save-record">${icon('check')}<span>Salvar lançamento</span></button></footer></form>`, {
    beforeClose: guard.beforeClose
  });
  const form = dialog.element.querySelector('#record-form');
  function choices(selected) {
    const options = currentType === 'income' ? [INCOME_CATEGORY, CATEGORIES.at(-1)] : CATEGORIES;
    dialog.element.querySelector('#category-choices').innerHTML = options.map((item) => `<label class="category-choice"><input type="radio" name="category" value="${item.id}" ${item.id === selected ? 'checked' : ''}>${icon(item.icon)}<span>${item.name}</span></label>`).join('');
  }
  choices(record?.category || (currentType === 'income' ? 'recebimentos' : 'alimentacao'));
  guard.bind(form);
  form.querySelectorAll('[name="type"]').forEach((input) => input.addEventListener('change', () => { currentType = input.value; choices(currentType === 'income' ? 'recebimentos' : 'alimentacao'); const option = form.querySelector('#credit-form-option'); if (option) option.hidden = currentType !== 'expense'; guard.update(); }));
  form.querySelector('#use-credit')?.addEventListener('click', () => { const fields = Object.fromEntries(new FormData(form)); cards.openEditor(null, { amount: fields.amount, description: fields.description, category: fields.category, note: fields.note, firstMonth: selectedMonth }); });
  form.querySelector('#date').addEventListener('blur', (event) => {
    const parsed = parseDateInput(event.target.value);
    if (parsed) event.target.value = parsed.split('-').reverse().join('/');
    guard.update();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); if (pending || event.isComposing) return;
    const values = Object.fromEntries(new FormData(form));
    const data = { id: record?.id || crypto.randomUUID(), type: values.type, description: values.description.trim(), category: values.category, cents: parseAmount(values.amount), date: parseDateInput(values.date), note: values.note.trim(), updatedAt: new Date().toISOString() };
    const errors = validateRecord(data);
    if (showFieldErrors(form, errors)) return;
    pending = true; const save = form.querySelector('#save-record'); save.disabled = true; save.setAttribute('aria-busy', 'true');
    await new Promise((resolve) => requestAnimationFrame(resolve));
    try {
      const currentRecord = record && snapshot.records.find((item) => item.id === record.id);
      if (record && !currentRecord) throw new Error('Este lançamento foi removido em outra aba. Feche e confira o histórico.');
      if (record && currentRecord.updatedAt !== record.updatedAt) throw new Error('Este lançamento foi alterado em outra aba. Copie as informações que precisar, feche este formulário e reabra o lançamento atualizado.');
      const next = record ? snapshot.records.map((item) => item.id === record.id ? data : item) : [...snapshot.records, data];
      await persist(next); selectedMonth = data.date.slice(0, 7); selectedBar = selectedMonth; query = ''; typeFilter = 'all'; categoryFilter = ''; pageSize = 20;
      dialog.close(true); if (route() !== 'historico') location.hash = 'historico'; else render(); notify(record ? 'Lançamento atualizado.' : 'Lançamento salvo.');
    } catch (error) { const errorElement = form.querySelector('#form-error'); errorElement.textContent = error.message; errorElement.hidden = false; errorElement.scrollIntoView({ block: 'nearest' }); }
    finally { pending = false; if (save.isConnected) { save.disabled = false; save.removeAttribute('aria-busy'); } }
  });
}
function openDetail(id) {
  const record = records().find((item) => item.id === id); if (!record) return;
  if (record.cardPurchaseId) { selectedCardMonth = record.invoiceMonth; cards.openDetail(record.cardPurchaseId); return; }
  dialog.open(`${dialogHeader('Detalhes do lançamento')}<div class="sheet-body detail-body"><span class="detail-icon">${icon(category(record.category).icon)}</span><h3 class="detail-name">${e(record.description)}</h3><p class="detail-value">${hiddenValues ? '••••' : e(signedMoney(record))}</p><dl class="detail-list"><div><dt>Tipo</dt><dd>${typeName(record.type)}</dd></div><div><dt>Categoria</dt><dd>${e(category(record.category).name)}</dd></div><div><dt>Data</dt><dd>${record.date.split('-').reverse().join('/')}</dd></div>${record.note ? `<div class="detail-note"><dt>Observação</dt><dd>${e(record.note)}</dd></div>` : ''}</dl>${demonstration ? '<p class="field-hint">Este lançamento é um exemplo fictício.</p>' : `<div class="detail-actions">${actionButton('edit', 'Editar lançamento', 'edit', 'button button-secondary', `data-id="${e(id)}"`)}<button type="button" class="text-button delete-link" data-action="delete" data-id="${e(id)}">${icon('trash')} Excluir lançamento</button></div>`}</div>`, { compact: true });
}
function confirmDelete(id) {
  const record = snapshot.records.find((item) => item.id === id); if (!record) return;
  let pending = false;
  dialog.open(`${dialogHeader('Excluir lançamento?')}<div class="sheet-body"><p class="confirmation-copy">${e(record.description)}${hiddenValues ? '' : ` · ${e(signedMoney(record))}`} sairá do histórico e dos totais. Você poderá desfazer ou recuperar em Lançamentos excluídos.</p><p class="form-error" id="delete-error" role="alert" hidden></p><div class="confirmation-actions"><button type="button" class="button button-secondary full-width" data-close autofocus>Manter lançamento</button><button type="button" class="button button-destructive full-width" id="confirm-delete">${icon('trash')} Excluir lançamento</button></div></div>`, { compact: true });
  dialog.element.querySelector('#confirm-delete').addEventListener('click', async () => {
    if (pending) return;
    const button = dialog.element.querySelector('#confirm-delete'); button.disabled = true; button.setAttribute('aria-busy', 'true'); pending = true;
    try {
      const next = moveToDeleted(snapshot, record);
      await persist(next.records, next.deletedRecords); dialog.close(true); render(); notify('Lançamento excluído. Você pode desfazer.');
    }
    catch (error) { const message = dialog.element.querySelector('#delete-error'); if (message) { message.hidden = false; message.textContent = error.message; } button.disabled = false; }
    finally { pending = false; button.removeAttribute('aria-busy'); }
  });
}
function openOptions() {
  dialog.open(`${dialogHeader('Sobre este aplicativo', 'Seu controle financeiro, pelo celular.')}<div class="sheet-body"><div class="options-info">${icon('info')}<p>Os lançamentos são salvos apenas neste navegador. Não há conta nem sincronização entre aparelhos. Guarde uma cópia dos seus registros antes de limpar os dados do navegador.</p></div><div class="option-actions">${actionButton('export', 'Exportar meus lançamentos', 'download', 'button button-secondary full-width')}${actionButton('import', 'Restaurar cópia de segurança', 'upload', 'button button-secondary full-width', demonstration || storageError ? 'disabled' : '')}${actionButton('deleted', `Lançamentos excluídos (${snapshot.deletedRecords.length + snapshot.deletedPurchases.length})`, 'trash', 'button button-secondary full-width', demonstration || storageError ? 'disabled' : '')}${actionButton(demonstration ? 'exit-demo' : 'demo', demonstration ? 'Sair da demonstração' : 'Ver demonstração', 'chart', 'button button-secondary full-width')}</div>${demonstration ? '<p class="field-hint">Saia da demonstração para restaurar uma cópia ou recuperar lançamentos.</p>' : ''}<p class="field-hint">A cópia inclui lançamentos, compras no cartão, pagamentos e excluídos. O nome do aplicativo ainda será definido.</p></div>`, { compact: true });
}
function showHistory(month) {
  selectedMonth = month; selectedBar = month; query = ''; typeFilter = 'all'; categoryFilter = ''; pageSize = 20;
  if (route() !== 'historico') location.hash = 'historico'; else render();
}
function openImport() {
  if (demonstration || storageError) return;
  let plan = null, selection = 0, saving = false;
  dialog.open(`${dialogHeader('Restaurar cópia de segurança', 'Confira a cópia antes de adicionar os lançamentos.')}<div class="sheet-body"><p class="confirmation-copy">Seus lançamentos atuais serão mantidos. A cópia adiciona apenas registros ainda ausentes; versões diferentes do mesmo lançamento não substituem as que estão aqui.</p><input id="backup-file" type="file" accept=".json,application/json" aria-label="Arquivo da cópia de segurança" hidden><div class="option-actions"><button type="button" id="choose-backup" class="button button-secondary full-width">${icon('upload')}<span>Escolher arquivo JSON</span></button></div><p class="field-hint">Arquivo JSON exportado por este aplicativo, até 32 MB. A leitura acontece neste navegador.</p><p id="backup-filename" class="backup-filename" role="status" aria-live="polite">Nenhum arquivo selecionado.</p><div id="backup-preview" class="backup-preview" hidden></div><p id="backup-error" class="form-error" role="alert" hidden></p></div><footer class="sheet-footer"><button type="button" class="button button-secondary" data-close>Cancelar</button><button type="button" id="confirm-import" class="button button-primary" disabled>Restaurar cópia</button></footer>`, { beforeClose() { selection++; return !saving; } });
  const fileInput = dialog.element.querySelector('#backup-file'), choose = dialog.element.querySelector('#choose-backup'), confirm = dialog.element.querySelector('#confirm-import');
  const filename = dialog.element.querySelector('#backup-filename'), preview = dialog.element.querySelector('#backup-preview'), error = dialog.element.querySelector('#backup-error');
  choose.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0]; if (!file) return;
    const request = ++selection;
    plan = null; confirm.disabled = true; preview.hidden = true; error.hidden = true; filename.textContent = `Lendo ${file.name}…`;
    choose.disabled = true; choose.setAttribute('aria-busy', 'true');
    try {
      if (!/\.json$/i.test(file.name) || !file.size || file.size > MAX_BACKUP_BYTES) throw new Error('Escolha um arquivo JSON não vazio de até 32 MB.');
      const backup = parseBackup(await file.text());
      if (request !== selection) return;
      plan = planImport(store.read(), backup);
      filename.textContent = file.name;
      preview.innerHTML = `<h3>Prévia da restauração</h3><dl><div><dt>Adicionar ao histórico</dt><dd>${plan.added}</dd></div><div><dt>Adicionar compras no cartão</dt><dd>${plan.addedCards}</dd></div><div><dt>Adicionar aos excluídos</dt><dd>${plan.addedDeleted + plan.addedDeletedCards}</dd></div><div><dt>Já presentes</dt><dd>${plan.duplicates}</dd></div><div><dt>Versões diferentes, mantidas aqui</dt><dd>${plan.conflicts}</dd></div></dl><p>${plan.added + plan.addedDeleted + plan.addedCards + plan.addedDeletedCards ? 'Somente os registros ausentes serão adicionados. Compras no cartão conservam parcelas e pagamentos.' : 'Nenhum registro novo nesta cópia. Seus dados já estão preservados.'}</p>`;
      preview.hidden = false; confirm.disabled = !(plan.added + plan.addedDeleted + plan.addedCards + plan.addedDeletedCards);
    } catch (issue) { if (request === selection) { filename.textContent = file.name; error.textContent = issue.message; error.hidden = false; } }
    finally { if (request === selection) { choose.disabled = false; choose.removeAttribute('aria-busy'); fileInput.value = ''; } }
  });
  confirm.addEventListener('click', async () => {
    if (!plan || saving) return;
    saving = true; confirm.disabled = true; choose.disabled = true; confirm.setAttribute('aria-busy', 'true'); error.hidden = true;
    try {
      await persist(plan.records, plan.deletedRecords, plan.revision, { purchases: plan.purchases, deletedPurchases: plan.deletedPurchases });
      dialog.close(true);
      if (plan.addedRecords.length) showHistory(plan.addedRecords.map((record) => record.date.slice(0, 7)).sort().at(-1));
      else if (plan.addedCards) showCards(plan.addedPurchases[0].firstMonth);
      notify(`Cópia restaurada: ${plan.added} lançamentos, ${plan.addedCards} compras no cartão e ${plan.addedDeleted + plan.addedDeletedCards} excluídos.`);
    } catch (issue) {
      error.textContent = issue.code === 'conflict' ? `${issue.message} Escolha o arquivo novamente para atualizar a prévia.` : issue.message;
      error.hidden = false; if (issue.code === 'conflict') plan = null;
    } finally { saving = false; if (confirm.isConnected) { confirm.disabled = !plan; confirm.removeAttribute('aria-busy'); choose.disabled = false; } }
  });
}
function openDeleted(limit = 20, focusIndex = null) {
  if (demonstration || storageError) return;
  const items = [...snapshot.deletedRecords, ...snapshot.deletedPurchases].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  dialog.open(`${dialogHeader('Lançamentos excluídos', `${items.length} ${items.length === 1 ? 'registro disponível' : 'registros disponíveis'} para recuperar.`)}<div class="sheet-body"><p class="confirmation-copy">Os excluídos ficam neste navegador e na cópia de segurança. Eles não entram nos totais, nas faturas ou nos gráficos.</p><p id="restore-error" class="form-error" role="alert" hidden></p>${items.length ? `<ul class="recovery-list">${items.slice(0, limit).map((record) => `<li><h3>${e(record.description)}</h3><p>${record.installments ? `Compra no cartão · ${record.installments} parcelas · ${e(monthLabel(record.firstMonth))}` : `${typeName(record.type)} · ${e(category(record.category).name)} · ${e(record.date.split('-').reverse().join('/'))}`}</p><strong>${hiddenValues ? '••••' : e(record.installments ? money(record.cents) : signedMoney(record))}</strong><div>${actionButton('restore', 'Recuperar', 'undo', 'button button-secondary button-small', `data-id="${e(record.id)}"`)}<button type="button" class="text-button delete-link" data-action="forget" data-id="${e(record.id)}" aria-label="Excluir definitivamente ${e(record.description)}">Excluir definitivamente</button></div></li>`).join('')}</ul>${items.length > limit ? '<button type="button" id="more-deleted" class="button button-secondary full-width">Mostrar mais excluídos</button>' : ''}` : '<div class="compact-empty recovery-empty"><h3>Nenhum lançamento excluído</h3><p>Quando excluir um lançamento ou compra, você poderá recuperá-lo aqui.</p></div>'}</div>`, { compact: true, initialFocus: (element) => focusIndex === null ? null : element.querySelectorAll('.recovery-list [data-action="restore"]')[focusIndex] });
  dialog.element.querySelector('#more-deleted')?.addEventListener('click', () => openDeleted(limit + 20, limit));
}
async function recoverRecord(id, button) {
  if (demonstration || storageError || button.disabled) return;
  button.disabled = true; button.setAttribute('aria-busy', 'true');
  try {
    if (snapshot.deletedPurchases.some((item) => item.id === id)) {
      const next = restoreDeletedPurchase(snapshot, id);
      await persist(snapshot.records, snapshot.deletedRecords, snapshot.revision, next);
      dialog.close(true); showCards(next.purchase.firstMonth); notify('Compra recuperada. As parcelas voltaram às faturas.'); return;
    }
    const next = restoreDeleted(snapshot, id);
    await persist(next.records, next.deletedRecords);
    dialog.close(true); showHistory(next.record.date.slice(0, 7)); notify('Lançamento recuperado. Os totais foram atualizados.');
  } catch (issue) {
    const error = dialog.element.open ? dialog.element.querySelector('#restore-error') : document.querySelector('#undo-error');
    if (error) { error.textContent = issue.message; error.hidden = false; } else notify(issue.message);
  } finally { if (button.isConnected) { button.disabled = false; button.removeAttribute('aria-busy'); } }
}
function confirmForget(id) {
  const record = [...snapshot.deletedRecords, ...snapshot.deletedPurchases].find((item) => item.id === id); if (!record || demonstration || storageError) return;
  let pending = false;
  dialog.open(`${dialogHeader('Excluir definitivamente?')}<div class="sheet-body"><p class="confirmation-copy">${e(record.description)} será removido dos excluídos deste navegador. Você não poderá desfazer esta ação. Cópias de segurança já exportadas continuam disponíveis.</p><p id="forget-error" class="form-error" role="alert" hidden></p><div class="confirmation-actions"><button type="button" id="keep-deleted" class="button button-secondary full-width" autofocus>Manter nos excluídos</button><button type="button" id="confirm-forget" class="button button-destructive full-width">${icon('trash')} Excluir definitivamente</button></div></div>`, { compact: true });
  dialog.element.querySelector('#keep-deleted').addEventListener('click', () => openDeleted());
  dialog.element.querySelector('#confirm-forget').addEventListener('click', async (event) => {
    if (pending) return;
    pending = true; const button = event.currentTarget, keep = dialog.element.querySelector('#keep-deleted'); button.disabled = true; keep.disabled = true; button.setAttribute('aria-busy', 'true');
    try {
      if ([...snapshot.deletedRecords, ...snapshot.deletedPurchases].find((item) => item.id === id)?.deletedAt !== record.deletedAt) throw new Error('Este lançamento mudou em outra aba. Feche e confira os excluídos.');
      await persist(snapshot.records, snapshot.deletedRecords.filter((item) => item.id !== id), snapshot.revision, { deletedPurchases: snapshot.deletedPurchases.filter((item) => item.id !== id) });
      openDeleted(); notify('Lançamento excluído definitivamente.');
    } catch (issue) { const error = dialog.element.querySelector('#forget-error'); error.textContent = issue.message; error.hidden = false; }
    finally { pending = false; if (button.isConnected) { button.disabled = false; keep.disabled = false; button.removeAttribute('aria-busy'); } }
  });
}
function exportData() {
  try {
    const raw = store.raw() || JSON.stringify(snapshot, null, 2);
    const blob = new Blob([raw], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `minhas-financas-${today()}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); notify('Cópia dos seus dados preparada.');
  } catch { notify('Não foi possível acessar os dados para exportar.'); }
}
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]'); if (!button) return;
  if (button.disabled) return;
  const action = button.dataset.action;
  if (cards.handle(action, button)) return;
  if (action === 'income' || action === 'expense' || action === 'create') openEditor(action === 'income' ? 'income' : 'expense');
  else if (action === 'month') openMonth();
  else if (action === 'privacy') { hiddenValues = !hiddenValues; render(); main.querySelector('[data-action="privacy"]')?.focus(); }
  else if (action === 'category') { categoryFilter = button.dataset.category; typeFilter = 'expense'; query = ''; pageSize = 20; if (route() !== 'historico') location.hash = 'historico'; else render(); }
  else if (action === 'filter') {
    typeFilter = button.dataset.filter;
    if (categoryFilter && !categoryMatchesType(categoryFilter, typeFilter)) {
      categoryFilter = '';
      notify(`Filtro de categoria removido: não se aplica a ${typeFilter === 'income' ? 'entradas' : 'saídas'}.`);
    }
    pageSize = 20; render(); main.querySelector(`[data-filter="${typeFilter}"]`)?.focus();
  }
  else if (action === 'clear-category') { categoryFilter = ''; render(); main.querySelector(`[data-filter="${typeFilter}"]`)?.focus(); }
  else if (action === 'clear-search') { query = ''; pageSize = 20; render(); document.querySelector('#history-search')?.focus(); }
  else if (action === 'clear-filters') { query = ''; categoryFilter = ''; typeFilter = 'all'; pageSize = 20; render(); document.querySelector('#history-search')?.focus(); }
  else if (action === 'load-more') loadMoreHistory(button);
  else if (action === 'detail') openDetail(button.dataset.id);
  else if (action === 'edit') openEditor(undefined, snapshot.records.find((item) => item.id === button.dataset.id));
  else if (action === 'delete') confirmDelete(button.dataset.id);
  else if (action === 'demo') { demonstration = true; selectedMonth = currentMonth(); selectedBar = selectedMonth; query = ''; typeFilter = 'all'; categoryFilter = ''; pageSize = 20; dialog.close(true); if (route() !== 'resumo') location.hash = 'resumo'; else render(); window.scrollTo(0, 0); main.focus({ preventScroll: true }); notify('Demonstração ativada. Seus registros não foram alterados.'); }
  else if (action === 'exit-demo') { demonstration = false; query = ''; categoryFilter = ''; typeFilter = 'all'; dialog.close(true); render(); notify('Você está nos seus próprios registros.'); }
  else if (action === 'bar') { selectedBar = button.dataset.month; const scrollY = window.scrollY; render(); window.scrollTo(0, scrollY); main.querySelector(`[data-month="${selectedBar}"]`)?.focus({ preventScroll: true }); }
  else if (action === 'export') exportData();
  else if (action === 'import') openImport();
  else if (action === 'deleted') openDeleted();
  else if (action === 'restore') recoverRecord(button.dataset.id, button);
  else if (action === 'forget') confirmForget(button.dataset.id);
});
document.addEventListener('input', (event) => {
  if (event.target.id !== 'history-search' || event.isComposing) return;
  query = event.target.value; pageSize = 20; const position = event.target.selectionStart; render(); const search = document.querySelector('#history-search'); search.focus(); search.setSelectionRange(position, position);
});
document.addEventListener('compositionend', (event) => { if (event.target.id === 'history-search') event.target.dispatchEvent(new Event('input', { bubbles: true })); });
document.querySelector('#options-button').innerHTML = icon('more');
document.querySelector('.skip-link').addEventListener('click', (event) => { event.preventDefault(); main.focus(); main.scrollIntoView({ block: 'start' }); });
document.querySelector('#options-button').addEventListener('click', openOptions);
document.querySelectorAll('[data-icon]').forEach((element) => { element.innerHTML = icon(element.dataset.icon); });
window.addEventListener('hashchange', () => { if (dialog.element.open && !dialog.close()) { history.replaceState(null, '', lastHash); return; } lastHash = location.hash; render(); window.scrollTo(0, 0); main.focus({ preventScroll: true }); });
window.addEventListener('storage', (event) => { if (event.key === STORAGE_KEY || event.key === null) { load(); render(); notify('Seus lançamentos foram atualizados em outra aba.'); } });
window.addEventListener('beforeunload', (event) => { if (dialog.element.querySelector('form[data-draft]')?.dataset.dirty === 'true' && dialog.element.open) { event.preventDefault(); event.returnValue = ''; } });
function updateViewport() { const viewport = window.visualViewport; if (viewport) { document.documentElement.style.setProperty('--viewport-height', `${viewport.height}px`); document.documentElement.style.setProperty('--viewport-top', `${viewport.offsetTop}px`); } }
window.visualViewport?.addEventListener('resize', updateViewport); window.visualViewport?.addEventListener('scroll', updateViewport); updateViewport();
load(); render();

// Instalação como aplicativo (PWA): registra o service worker para funcionar sem internet.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
