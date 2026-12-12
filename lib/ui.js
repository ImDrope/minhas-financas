export function escapeHTML(value) { return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
const paths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
  history: '<path d="M5 3h14v18H5zM8 7h8M8 11h8M8 15h4"/>',
  chart: '<path d="M4 20h16M6 16v-4m6 4V5m6 11V8"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  down: '<path d="M17 7 7 17M7 7v10h10"/>',
  up: '<path d="M7 17 17 7M7 7h10v10"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  basket: '<path d="m7 9 5-6 5 6M3 9h18l-2 11H5ZM9 13v3m6-3v3"/>',
  house: '<path d="m3 10 9-7 9 7M5 9v12h14V9M10 21v-7h4v7"/>',
  car: '<path d="m5 8 2-5h10l2 5M4 8h16v10H4ZM6 18v3m12-3v3M7 12h1m8 0h1"/>',
  bag: '<path d="M5 7h14l1 14H4ZM9 8V6a3 3 0 0 1 6 0v2"/>',
  heart: '<path d="M20.8 4.8a5.4 5.4 0 0 0-7.6 0L12 6l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6L12 21l8.8-8.6a5.4 5.4 0 0 0 0-7.6Z"/>',
  spark: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',
  receipt: '<path d="m5 3 3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2ZM9 9h6m-6 4h6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  wallet: '<path d="M20 7H5a2 2 0 0 1 0-4h13v4M4 7v13h16V7M20 11h-6v5h6"/><path d="M16 13.5h.01"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h1m6 0h1"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="m3 3 18 18M10 5a11 11 0 0 1 12 7 16 16 0 0 1-3 4M6 6a16 16 0 0 0-4 6s3.5 7 10 7a12 12 0 0 0 5-1M10 10a3 3 0 0 0 4 4"/>',
  edit: '<path d="m14 5 5 5M4 20l5-1L21 7l-5-5L4 14ZM13 21h8"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  undo: '<path d="M9 5 3 11l6 6M3 11h11a7 7 0 0 1 7 7v3"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  filter: '<path d="M4 7h16M7 12h10m-7 5h4"/>',
  leaf: '<path d="M19 4C8 2 3 7 5 14s14 5 14-10ZM5 20 16 9"/>'
};
export function icon(name, className = '') { return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.grid}</svg>`; }
export function createDialogController(element) {
  let origin, beforeClose, focusFrame;
  function close(force = false) { if (!force && (element.querySelector('[aria-busy="true"]') || beforeClose?.() === false)) return false; element.close(); return true; }
  element.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  element.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const focusable = Array.from(element.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex="0"]')).filter((item) => !item.closest('[hidden]') && item.getClientRects().length && (item.type !== 'radio' || item.checked));
    const first = focusable[0], last = focusable.at(-1);
    if (!first) { event.preventDefault(); return; }
    if ((event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
  });
  element.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) close();
    if (event.target === element) { const rect = element.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close(); }
  });
  element.addEventListener('close', () => { cancelAnimationFrame(focusFrame); document.body.classList.remove('modal-open'); beforeClose = undefined; if (origin?.isConnected) origin.focus(); else document.querySelector('main')?.focus({ preventScroll: true }); });
  return {
    open(html, options = {}) {
      if (!element.open) origin = document.activeElement;
      element.classList.toggle('compact', Boolean(options.compact));
      element.innerHTML = html;
      beforeClose = options.beforeClose;
      if (!element.open) element.showModal();
      document.body.classList.add('modal-open');
      cancelAnimationFrame(focusFrame);
      focusFrame = requestAnimationFrame(() => {
        const requested = typeof options.initialFocus === 'function' ? options.initialFocus(element) : null;
        (requested || element.querySelector('[autofocus]') || element.querySelector('button:not(:disabled), input:not(:disabled), [tabindex="0"]'))?.focus();
      });
    }, close, element
  };
}
export function dialogHeader(title, subtitle = '') { return `<div class="sheet-handle" aria-hidden="true"></div><header class="sheet-header"><div><h2 id="dialog-title">${escapeHTML(title)}</h2>${subtitle ? `<p>${escapeHTML(subtitle)}</p>` : ''}</div><button type="button" class="icon-button" data-close aria-label="Fechar">${icon('close')}</button></header>`; }
export function draftWarning() { return '<div id="discard-warning" class="discard-warning" hidden><p>Há alterações não salvas. Quer descartá-las?</p><button type="button" class="button button-secondary" id="keep-editing">Continuar editando</button><button type="button" class="text-button" id="discard-changes">Descartar alterações</button></div>'; }
export function createDraftGuard(dialog, pending = () => false) {
  let form, initial = '';
  const state = () => JSON.stringify(Array.from(new FormData(form).entries()));
  const update = () => { if (form) form.dataset.dirty = String(state() !== initial); };
  return {
    beforeClose() {
      if (pending()) return false;
      if (form && state() !== initial) {
        const warning = form.querySelector('#discard-warning');
        warning.hidden = false; warning.scrollIntoView({ block: 'nearest' });
        form.querySelector('#keep-editing').focus(); return false;
      }
      return true;
    },
    bind(element, dirty = false) {
      form = element; form.dataset.draft = 'true'; initial = dirty ? '' : state(); update();
      for (const name of ['input', 'change']) form.addEventListener(name, update);
      form.querySelector('#keep-editing').addEventListener('click', () => { form.querySelector('#discard-warning').hidden = true; (form.querySelector('[autofocus]') || form.querySelector('input'))?.focus(); });
      form.querySelector('#discard-changes').addEventListener('click', () => dialog.close(true));
    }, update
  };
}
export function showFieldErrors(form, errors) {
  form.querySelectorAll('.field-error').forEach((item) => { item.textContent = ''; });
  form.querySelectorAll('[aria-invalid]').forEach((item) => item.removeAttribute('aria-invalid'));
  for (const [key, message] of Object.entries(errors)) {
    const error = form.querySelector(`#${key}-error`), input = form.querySelector(`[name="${key}"]`);
    if (error) error.textContent = message;
    if (input) { input.setAttribute('aria-invalid', 'true'); if (error) input.setAttribute('aria-describedby', error.id); }
  }
  if (!Object.keys(errors).length) return false;
  const first = form.querySelector('[aria-invalid="true"]'); first?.focus(); first?.scrollIntoView({ block: 'nearest' }); return true;
}
export function appendListItems(list, markup) {
  const index = list.children.length, fragment = document.createElement('template');
  fragment.innerHTML = markup;
  list.append(...fragment.content.firstElementChild.children);
  list.children[index]?.querySelector('button')?.focus();
}
