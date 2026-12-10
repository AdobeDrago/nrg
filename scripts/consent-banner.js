import { loadCSS } from './aem.js';
import { getLocale } from './locale.js';
import config from './martech-config.js';

const key = 'nrg-martech-demo-v1';
const es = getLocale() === 'es';
const labels = es ? {
  title: 'Tu privacidad',
  description: 'Elige qué usos de cookies permites en esta demostración.',
  preferences: 'Preferencias de cookies',
  scope: 'Tus preferencias se guardan en esta pestaña.',
  necessary: 'Estrictamente necesarias',
  always: 'Siempre activas',
  analytics: 'Analítica',
  personalization: 'Personalización',
  personalizationDetail: 'Requiere analítica en páginas con contenido personalizado.',
  advertising: 'Publicidad',
  accept: 'Permitir todas',
  reject: 'Solo necesarias',
  save: 'Guardar selección',
  close: 'Cerrar',
} : {
  title: 'Your privacy choices',
  description: 'Choose which cookie uses to allow in this demo.',
  preferences: 'Cookie preferences',
  scope: 'Your preferences are saved in this tab.',
  necessary: 'Strictly necessary',
  always: 'Always active',
  analytics: 'Analytics',
  personalization: 'Personalization',
  personalizationDetail: 'Requires analytics on pages with personalized content.',
  advertising: 'Advertising',
  accept: 'Allow all',
  reject: 'Necessary only',
  save: 'Save choices',
  close: 'Close',
};

export default async function showBanner(publish) {
  const { groups } = config;
  const optional = ['analytics', 'personalization', 'advertising'];
  const url = new URL(window.location.href);
  const reset = ['', '1', 'true'].includes(url.searchParams.get('cmpreset'));
  if (reset) {
    try { sessionStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
    url.searchParams.delete('cmpreset');
    window.history.replaceState(window.history.state, '', url);
  }
  const read = () => {
    try {
      const value = JSON.parse(sessionStorage.getItem(key));
      if (Array.isArray(value) && value.includes(groups.necessary)) return value;
    } catch { /* Storage may be disabled. */ }
    return null;
  };
  let choice = reset ? null : read();
  publish(choice);
  const root = document.createElement('div');
  root.className = 'consent-demo';
  root.innerHTML = `
    <aside class="consent-notice" aria-labelledby="consent-notice-title">
      <div class="consent-notice-inner">
        <div><h2 id="consent-notice-title">${labels.title}</h2><p>${labels.description}</p></div>
        <div class="consent-actions">
          <button type="button" data-action="accept">${labels.accept}</button>
          <button type="button" data-action="reject" class="consent-secondary">${labels.reject}</button>
          <button type="button" data-action="open" aria-haspopup="dialog" class="consent-secondary">${labels.preferences}</button>
        </div>
      </div>
    </aside>
    <dialog class="consent-dialog" aria-labelledby="consent-preferences-title" aria-describedby="consent-description">
      <form method="dialog">
        <div class="consent-dialog-head">
          <h2 id="consent-preferences-title">${labels.preferences}</h2>
          <button type="button" data-action="close" class="consent-close" aria-label="${labels.close}">×</button>
        </div>
        <p id="consent-description">${labels.scope}</p>
        <div class="consent-category"><strong>${labels.necessary}</strong><span>${labels.always}</span></div>
        ${optional.map((name) => `<label class="consent-category"><span><strong>${labels[name]}</strong>${name === 'personalization' ? `<small>${labels.personalizationDetail}</small>` : ''}</span><input type="checkbox" name="${name}"></label>`).join('')}
        <div class="consent-actions">
          <button type="submit">${labels.save}</button>
          <button type="button" data-action="reject" class="consent-secondary">${labels.reject}</button>
          <button type="button" data-action="accept" class="consent-secondary">${labels.accept}</button>
        </div>
      </form>
    </dialog>`;
  const notice = root.querySelector('aside');
  const dialog = root.querySelector('dialog');
  const form = dialog.querySelector('form');
  const forceNotice = ['1', 'true'].includes(url.searchParams.get('cookiebanner'));
  notice.hidden = !!choice && !forceNotice;
  function open() {
    optional.forEach((name) => { form.elements[name].checked = !!choice?.includes(groups[name]); });
    if (!dialog.open) dialog.showModal();
  }
  function save(names) {
    choice = [groups.necessary, ...names.map((name) => groups[name])];
    try { sessionStorage.setItem(key, JSON.stringify(choice)); } catch { /* Use in memory. */ }
    publish(choice);
    if (dialog.open) dialog.close();
    notice.hidden = true;
    if (root.contains(document.activeElement) || document.activeElement === document.body) {
      document.querySelector('footer .cookie-preferences')?.focus({ preventScroll: true });
    }
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    save(optional.filter((name) => form.elements[name].checked));
  });
  root.addEventListener('click', (event) => {
    const action = event.target.closest('button')?.dataset.action;
    if (action === 'open') open();
    if (action === 'close') dialog.close();
    if (action === 'accept') save(optional);
    if (action === 'reject') save([]);
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    choice = read();
    publish(choice);
    if (dialog.open) dialog.close();
    notice.hidden = !!choice && !forceNotice;
  });
  await loadCSS(`${window.hlx.codeBasePath}/styles/consent-demo.css`).catch(() => {});
  document.body.append(root);
  return open;
}
