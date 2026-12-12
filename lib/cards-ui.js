import { CATEGORIES, category, money, amountInput, parseAmount, currentMonth, monthLabel, shiftMonth, validMonth, today, parseDateInput } from './finance.js';
import { invoice, installmentAmount, installmentMonth, monthInput, parseMonthInput, validatePurchase, savePurchase, settleInvoice, reopenInvoice } from './cards.js';
import { movePurchaseToDeleted } from './recovery.js';
import { icon, escapeHTML as e, dialogHeader, draftWarning, createDraftGuard, showFieldErrors, appendListItems } from './ui.js';

const button = (action, label, name = 'plus', style = 'button button-secondary', extra = '') => `<button type="button" class="${style}" data-action="card-${action}" ${extra}>${icon(name)}<span>${e(label)}</span></button>`;
const installmentLabel = (number, total) => total === 1 ? 'À vista no crédito' : `Parcela ${number}/${total}`;
export function createCardsUI(context) {
  const { dialog, notify } = context;
  const amount = (cents) => context.hidden() ? '••••' : money(cents);
  const available = () => {
    if (context.demo()) { notify('Saia da demonstração para registrar suas compras.'); return false; }
    if (context.storageError()) { notify('Resolva o acesso ao armazenamento antes de registrar.'); return false; }
    return true;
  };
  const purchases = () => context.demo() ? [] : context.snapshot().purchases;
  let pageSize = 20, lastMonth = '';
  function rowsMarkup(items) { return items.map((item) => `<li><button type="button" class="transaction" data-action="card-detail" data-id="${e(item.purchase.id)}" aria-label="${e(item.purchase.description)}, ${installmentLabel(item.number, item.purchase.installments)}, ${item.settlement ? 'paga' : 'pendente'}, ${context.hidden() ? 'valor oculto' : e(money(item.cents))}"><span class="transaction-icon">${icon(category(item.purchase.category).icon)}</span><span class="transaction-copy"><span class="transaction-name">${e(item.purchase.description)}</span><span class="transaction-meta">${installmentLabel(item.number, item.purchase.installments)} · ${e(category(item.purchase.category).name)}</span></span><span class="transaction-values"><span class="transaction-money">${amount(item.cents)}</span><span class="transaction-date">${item.settlement ? 'Paga' : 'Pendente'}</span></span></button></li>`).join(''); }
  function page() {
    const month = context.month(), data = invoice(purchases(), month);
    if (month !== lastMonth) { lastMonth = month; pageSize = 20; }
    return `<p class="page-description cards-description">Suas compras, mês a mês.</p>
      <div class="invoice-month-nav"><button type="button" class="icon-button" data-action="card-previous" aria-label="Fatura do mês anterior" ${month === '1900-01' ? 'disabled' : ''}>${icon('left')}</button><span>${e(monthLabel(month))}</span><button type="button" class="icon-button" data-action="card-next" aria-label="Fatura do próximo mês" ${month === '9999-12' ? 'disabled' : ''}>${icon('right')}</button></div>
      <section class="invoice-summary chart-panel" aria-label="Fatura do mês"><div class="invoice-caption"><span>Total da fatura</span><span class="invoice-state">${!data.items.length ? 'Sem compras' : !data.pending ? 'Paga' : data.paid ? 'Pagamento parcial registrado' : month < currentMonth() ? 'Pagamento não registrado' : 'Em aberto'}</span></div><div class="balance-value" data-testid="invoice-total">${amount(data.total)}</div><div class="summary-totals"><div><span class="total-label">Pago</span><strong class="total-number">${amount(data.paid)}</strong></div><div><span class="total-label">Pendente</span><strong class="total-number" data-testid="invoice-pending">${amount(data.pending)}</strong></div></div><p class="field-hint">Previsão separada do saldo. A saída entra na data em que você registrar o pagamento.</p>
      ${data.pending ? button('pay', data.paid ? 'Marcar restante como pago' : 'Marcar fatura como paga', 'check', 'button button-primary full-width invoice-pay') : ''}${data.paid ? button('reopen', 'Corrigir pagamento da fatura', 'undo', 'text-button full-width') : ''}</section>
      <section class="invoice-purchases" aria-labelledby="invoice-purchases-title"><div class="section-heading"><h2 id="invoice-purchases-title">Compras da fatura</h2>${button('create', 'Nova', 'plus', 'button button-primary button-small')}</div>${data.items.length ? `<ul class="transaction-list">${rowsMarkup(data.items.slice(0, pageSize))}</ul>${data.items.length > pageSize ? button('more', `Mostrar mais (${data.items.length - pageSize})`, 'down', 'button button-secondary full-width') : ''}` : `<div class="empty-state compact-empty"><span class="empty-icon">${icon('card')}</span><h3>Nenhuma compra nesta fatura</h3><p>Registre uma compra à vista ou parcelada e escolha o mês da primeira parcela.</p>${button('create', 'Registrar compra', 'plus', 'button button-primary')}</div>`}</section>
      <section class="upcoming-invoices" aria-labelledby="upcoming-title"><div class="section-heading"><h2 id="upcoming-title">Próximos meses</h2><span class="section-note">Valores pendentes</span></div><ul>${Array.from({ length: Math.min(6, (9999 - Number(month.slice(0, 4))) * 12 + 12 - Number(month.slice(5))) }, (_, index) => { const value = shiftMonth(month, index + 1), upcoming = invoice(purchases(), value); return `<li><button type="button" data-action="card-month" data-month="${value}" class="upcoming-month"><span>${e(monthLabel(value))}</span><strong>${amount(upcoming.pending)}</strong>${icon('chevron')}</button></li>`; }).join('')}</ul></section>
      <p class="local-note">${icon('info')} ${context.demo() ? 'As compras de demonstração não incluem cartões.' : 'Uma visão conjunta, sem cadastro de cartões ou conexão com bancos.'}</p>`;
  }
  function openEditor(purchase = null, seed = {}) {
    if (!available()) return;
    if (purchase?.settled.length) { notify('Reabra as faturas pagas desta compra antes de editar.'); return; }
    const captured = context.snapshot(), initial = purchase || seed;
    let pending = false;
    const guard = createDraftGuard(dialog, () => pending);
    const firstMonth = initial.firstMonth || context.month();
    dialog.open(`${dialogHeader(purchase ? 'Editar compra no cartão' : 'Nova compra no cartão', 'O mês da primeira parcela define as próximas faturas.')}<form id="record-form" novalidate><div class="sheet-body form-body"><fieldset class="type-selector"><legend class="sr-only">Pagamento no cartão</legend><label><input type="radio" name="payment" value="single" ${!initial.installments || initial.installments === 1 ? 'checked' : ''}><span>À vista</span></label><label><input type="radio" name="payment" value="installments" ${initial.installments > 1 ? 'checked' : ''}><span>Parcelado</span></label></fieldset>
      <div class="field amount-field"><label for="amount">Valor total da compra</label><div class="amount-input-wrap"><span aria-hidden="true">R$</span><input id="amount" name="amount" inputmode="decimal" type="text" autocomplete="off" placeholder="0,00" value="${initial.cents ? amountInput(initial.cents) : e(initial.amount || '')}" aria-describedby="amount-error" autofocus></div><p id="amount-error" class="field-error"></p></div>
      <div class="field"><label for="description">Descrição</label><input id="description" name="description" type="text" maxlength="160" autocomplete="off" placeholder="Ex.: compras para casa" value="${e(initial.description || '')}" aria-describedby="description-error"><p id="description-error" class="field-error"></p></div>
      <div class="field" id="installments-field" ${initial.installments > 1 ? '' : 'hidden'}><label for="installments">Quantidade de parcelas</label><input id="installments" name="installments" type="text" inputmode="numeric" autocomplete="off" value="${initial.installments > 1 ? initial.installments : 2}" aria-describedby="installments-error"><p id="installments-error" class="field-error"></p></div>
      <div class="field"><label for="firstMonth">Mês da primeira parcela</label><div class="date-input-wrap">${icon('calendar')}<input id="firstMonth" name="firstMonth" type="text" inputmode="numeric" autocomplete="off" maxlength="7" placeholder="mm/aaaa" value="${e(monthInput(firstMonth))}" aria-describedby="firstMonth-hint firstMonth-error"></div><p id="firstMonth-hint" class="field-hint">Informe o mês da fatura, como 11/2026. Pode ser um mês futuro.</p><p id="firstMonth-error" class="field-error"></p></div>
      <p class="installment-preview" id="installment-preview" role="status" aria-live="polite"></p>
      <fieldset class="category-field"><legend>Categoria</legend><div class="category-choices">${CATEGORIES.map((item) => `<label class="category-choice"><input type="radio" name="category" value="${item.id}" ${item.id === (initial.category || 'alimentacao') ? 'checked' : ''}>${icon(item.icon)}<span>${item.name}</span></label>`).join('')}</div><p id="category-error" class="field-error"></p></fieldset>
      <div class="field"><label for="note">Observação <span class="optional">opcional</span></label><textarea id="note" name="note" rows="2" maxlength="500" aria-describedby="note-error">${e(initial.note || '')}</textarea><p id="note-error" class="field-error"></p></div><p id="form-error" class="form-error" role="alert" hidden></p>${draftWarning()}</div><footer class="sheet-footer"><button type="button" class="button button-secondary" data-close>Cancelar</button><button type="submit" class="button button-primary" id="save-purchase">${icon('check')}<span>Salvar compra</span></button></footer></form>`, { beforeClose: guard.beforeClose });
    const form = dialog.element.querySelector('form');
    const values = () => {
      const fields = Object.fromEntries(new FormData(form));
      const installments = fields.payment === 'single' ? 1 : /^\d+$/.test(fields.installments) ? Number(fields.installments) : null;
      return { id: purchase?.id || '', description: fields.description.trim(), cents: parseAmount(fields.amount), category: fields.category, installments, firstMonth: parseMonthInput(fields.firstMonth), note: fields.note.trim(), settled: [] };
    };
    function preview() {
      const fields = values(), error = validatePurchase({ ...fields, description: fields.description || 'Compra' });
      const text = form.querySelector('#installment-preview');
      if (error.amount || error.installments || error.firstMonth) { text.textContent = 'O valor total será distribuído nas faturas, sem alterar o saldo agora.'; return; }
      const first = installmentAmount(fields, 1), last = installmentAmount(fields, fields.installments);
      text.textContent = `${fields.installments === 1 ? `Uma parcela de ${money(first)}` : `${fields.installments} parcelas de ${first === last ? money(first) : `${money(last)} a ${money(first)}`}`} · de ${monthLabel(fields.firstMonth)}${fields.installments > 1 ? ` a ${monthLabel(installmentMonth(fields, fields.installments))}` : ''}.`;
    }
    form.querySelectorAll('[name="payment"]').forEach((input) => input.addEventListener('change', () => { const multiple = form.querySelector('[name="payment"]:checked').value === 'installments'; form.querySelector('#installments-field').hidden = !multiple; form.querySelector('#installments').disabled = !multiple; preview(); guard.update(); }));
    form.querySelector('#installments').disabled = !(initial.installments > 1);
    form.querySelector('#firstMonth').addEventListener('blur', (event) => { const month = parseMonthInput(event.target.value); if (month) event.target.value = monthInput(month); guard.update(); });
    for (const eventName of ['input', 'change']) form.addEventListener(eventName, preview);
    guard.bind(form, !purchase && Boolean(seed.amount || seed.cents || seed.description || seed.note)); preview();
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); if (pending || event.isComposing) return;
      const data = { ...values(), id: purchase?.id || crypto.randomUUID(), updatedAt: new Date().toISOString() };
      if (showFieldErrors(form, validatePurchase(data))) return;
      const save = form.querySelector('#save-purchase'); pending = true; save.disabled = true; save.setAttribute('aria-busy', 'true');
      await new Promise((resolve) => requestAnimationFrame(resolve));
      try {
        const next = savePurchase(captured.purchases, data);
        await context.save(next, captured.deletedPurchases, captured.revision);
        dialog.close(true); context.show(data.firstMonth); notify(purchase ? 'Compra atualizada.' : 'Compra salva. As parcelas já estão nas próximas faturas.');
      } catch (error) { showError(form, error); }
      finally { pending = false; if (save.isConnected) { save.disabled = false; save.removeAttribute('aria-busy'); } }
    });
  }
  function openDetail(id) {
    const purchase = purchases().find((item) => item.id === id); if (!purchase) return;
    const locked = Boolean(purchase.settled.length);
    dialog.open(`${dialogHeader('Detalhes da compra')}<div class="sheet-body detail-body"><span class="detail-icon">${icon('card')}</span><h3 class="detail-name">${e(purchase.description)}</h3><p class="detail-value">${amount(purchase.cents)}</p><dl class="detail-list"><div><dt>Categoria</dt><dd>${e(category(purchase.category).name)}</dd></div><div><dt>Parcelamento</dt><dd>${purchase.installments === 1 ? 'À vista no crédito' : `${purchase.installments} parcelas`}</dd></div><div><dt>Primeira fatura</dt><dd>${e(monthLabel(purchase.firstMonth))}</dd></div><div><dt>Última fatura</dt><dd>${e(monthLabel(installmentMonth(purchase, purchase.installments)))}</dd></div><div><dt>Parcelas pagas</dt><dd>${purchase.settled.length} de ${purchase.installments}</dd></div>${purchase.note ? `<div class="detail-note"><dt>Observação</dt><dd>${e(purchase.note)}</dd></div>` : ''}</dl>${locked ? '<p class="field-hint">Para editar ou excluir, reabra as faturas pagas desta compra. Isso preserva as saídas já registradas.</p>' : ''}<div class="detail-actions">${button('schedule', 'Ver todas as parcelas', 'calendar', 'button button-secondary', `data-id="${e(id)}"`)}${button('edit', 'Editar compra', 'edit', 'button button-secondary', `data-id="${e(id)}" ${locked ? 'disabled' : ''}`)}${button('delete', 'Excluir compra', 'trash', 'text-button delete-link', `data-id="${e(id)}" ${locked ? 'disabled' : ''}`)}</div></div>`, { compact: true });
  }
  function openSchedule(id, limit = 20, focusIndex = null) {
    const purchase = purchases().find((item) => item.id === id); if (!purchase) return;
    dialog.open(`${dialogHeader('Parcelas da compra', purchase.description)}<div class="sheet-body"><p class="field-hint">Toque em um mês para consultar a fatura e corrigir o pagamento, se necessário.</p><ul class="purchase-schedule">${Array.from({ length: Math.min(limit, purchase.installments) }, (_, index) => { const number = index + 1, month = installmentMonth(purchase, number), settlement = purchase.settled.find((item) => item.number === number); return `<li><button type="button" class="upcoming-month" data-action="card-month" data-month="${month}"><span>${number}/${purchase.installments} · ${e(monthLabel(month))}<small>${settlement ? `Paga em ${settlement.date.split('-').reverse().join('/')}` : 'Pendente'}</small></span><strong>${amount(installmentAmount(purchase, number))}</strong>${icon('chevron')}</button></li>`; }).join('')}</ul>${limit < purchase.installments ? button('more-schedule', 'Mostrar mais parcelas', 'down', 'button button-secondary full-width', `data-id="${e(id)}" data-limit="${limit}"`) : ''}</div>`, { initialFocus: (element) => focusIndex === null ? null : element.querySelectorAll('.purchase-schedule button')[focusIndex] });
  }
  function showError(container, error) { const element = container.querySelector('#form-error'); element.textContent = error.code === 'conflict' ? `${error.message} Feche esta folha e abra novamente para conferir os dados atualizados.` : error.message; element.hidden = false; element.scrollIntoView({ block: 'nearest' }); }
  function openPayment(reopen = false) {
    if (!available()) return;
    const captured = context.snapshot(), month = context.month(), data = invoice(captured.purchases, month);
    if (reopen ? !data.paid : !data.pending) return;
    let pending = false;
    const guard = createDraftGuard(dialog, () => pending);
    if (reopen) {
      dialog.open(`${dialogHeader('Reabrir fatura?')}<div class="sheet-body"><p class="confirmation-copy">Os pagamentos registrados na fatura de ${e(monthLabel(month))}, de ${amount(data.paid)}, voltarão a ficar pendentes. As saídas correspondentes sairão do Histórico e dos gráficos. Você poderá registrar o pagamento novamente.</p><p id="form-error" class="form-error" role="alert" hidden></p><div class="confirmation-actions"><button type="button" class="button button-secondary" data-close autofocus>Manter pagamento</button><button type="button" class="button button-destructive" id="confirm-reopen">Reabrir fatura</button></div></div>`, { compact: true });
      dialog.element.querySelector('#confirm-reopen').addEventListener('click', async (event) => {
        if (pending) return;
        const submit = event.currentTarget; pending = true; submit.disabled = true; submit.setAttribute('aria-busy', 'true');
        try { await context.save(reopenInvoice(captured.purchases, month), captured.deletedPurchases, captured.revision); dialog.close(true); context.show(month); notify('Fatura reaberta. O saldo foi atualizado.'); }
        catch (error) { showError(dialog.element, error); }
        finally { pending = false; if (submit.isConnected) { submit.disabled = false; submit.removeAttribute('aria-busy'); } }
      });
      return;
    }
    dialog.open(`${dialogHeader('Registrar pagamento', monthLabel(month))}<form id="payment-form" novalidate><div class="sheet-body form-body"><p class="confirmation-copy">Marcar ${amount(data.pending)} como pago registra as saídas nas categorias das compras. Esta ação apenas atualiza seu controle no aplicativo.</p><div class="field"><label for="date">Data do pagamento</label><input id="date" name="date" type="text" inputmode="numeric" autocomplete="off" maxlength="10" value="${today().split('-').reverse().join('/')}" aria-describedby="date-hint date-error" autofocus><p id="date-hint" class="field-hint">A saída entra no saldo desta data. Use hoje ou uma data anterior.</p><p id="date-error" class="field-error"></p></div><p id="form-error" class="form-error" role="alert" hidden></p>${draftWarning()}</div><footer class="sheet-footer"><button type="button" class="button button-secondary" data-close>Cancelar</button><button type="submit" id="save-payment" class="button button-primary">Marcar como paga</button></footer></form>`, { beforeClose: guard.beforeClose });
    const form = dialog.element.querySelector('form'); guard.bind(form);
    form.querySelector('#date').addEventListener('blur', (event) => { const date = parseDateInput(event.target.value); if (date) event.target.value = date.split('-').reverse().join('/'); guard.update(); });
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); if (pending || event.isComposing) return;
      const date = parseDateInput(new FormData(form).get('date'));
      if (showFieldErrors(form, !date || date > today() ? { date: 'Informe a data do pagamento, até hoje.' } : {})) return;
      const submit = form.querySelector('#save-payment'); pending = true; submit.disabled = true; submit.setAttribute('aria-busy', 'true');
      await new Promise((resolve) => requestAnimationFrame(resolve));
      try { await context.save(settleInvoice(captured.purchases, month, date), captured.deletedPurchases, captured.revision); dialog.close(true); context.show(month); notify('Pagamento registrado. O saldo e os gráficos foram atualizados.'); }
      catch (error) { showError(form, error); }
      finally { pending = false; if (submit.isConnected) { submit.disabled = false; submit.removeAttribute('aria-busy'); } }
    });
  }
  function confirmDelete(id) {
    if (!available()) return;
    const captured = context.snapshot(), purchase = captured.purchases.find((item) => item.id === id);
    if (!purchase || purchase.settled.length) return;
    let pending = false;
    dialog.open(`${dialogHeader('Excluir compra e parcelas?')}<div class="sheet-body"><p class="confirmation-copy">${e(purchase.description)} e suas ${purchase.installments} ${purchase.installments === 1 ? 'parcela sairá' : 'parcelas sairão'} das faturas. Você poderá recuperar a compra em Lançamentos excluídos.</p><p id="form-error" class="form-error" role="alert" hidden></p><div class="confirmation-actions"><button type="button" class="button button-secondary" data-close autofocus>Manter compra</button><button type="button" id="confirm-delete-purchase" class="button button-destructive">Excluir compra</button></div></div>`, { compact: true });
    dialog.element.querySelector('#confirm-delete-purchase').addEventListener('click', async (event) => {
      if (pending) return;
      const submit = event.currentTarget; pending = true; submit.disabled = true; submit.setAttribute('aria-busy', 'true');
      try { const next = movePurchaseToDeleted(captured, purchase); await context.save(next.purchases, next.deletedPurchases, captured.revision); dialog.close(true); notify('Compra excluída. Você pode desfazer ou recuperar todas as parcelas.'); }
      catch (error) { showError(dialog.element, error); }
      finally { pending = false; if (submit.isConnected) { submit.disabled = false; submit.removeAttribute('aria-busy'); } }
    });
  }
  function handle(action, target) {
    if (!action.startsWith('card-')) return false;
    if (action === 'card-create') openEditor();
    else if (action === 'card-more') {
      const items = invoice(purchases(), context.month()).items, start = pageSize;
      pageSize = Math.min(pageSize + 20, items.length);
      const list = document.querySelector('.invoice-purchases .transaction-list');
      if (list) appendListItems(list, `<ul>${rowsMarkup(items.slice(start, pageSize))}</ul>`);
      if (pageSize < items.length) target.querySelector('span').textContent = `Mostrar mais (${items.length - pageSize})`;
      else target.remove();
    }
    else if (action === 'card-detail') openDetail(target.dataset.id);
    else if (action === 'card-edit') openEditor(purchases().find((item) => item.id === target.dataset.id));
    else if (action === 'card-delete') confirmDelete(target.dataset.id);
    else if (action === 'card-schedule') openSchedule(target.dataset.id);
    else if (action === 'card-more-schedule') openSchedule(target.dataset.id, Number(target.dataset.limit) + 20, Number(target.dataset.limit));
    else if (action === 'card-pay') openPayment();
    else if (action === 'card-reopen') openPayment(true);
    else if (action === 'card-month') { dialog.close(true); context.show(target.dataset.month); }
    else if (action === 'card-previous' || action === 'card-next') {
      const month = shiftMonth(context.month(), action === 'card-next' ? 1 : -1);
      if (validMonth(month)) { context.show(month); document.querySelector(`[data-action="${action}"]:not(:disabled)`)?.focus(); }
    }
    return true;
  }
  return { page, openEditor, openDetail, handle };
}
