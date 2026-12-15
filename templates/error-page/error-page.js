import { localePrefix } from '../../scripts/locale.js';
import { uiText } from '../../scripts/ui-text.js';
import { buildZipSearch } from '../../scripts/zip-form.js';

// the placeholders sheet overrides these defaults (keys 'error-page-<key>')
const T = uiText('error-page', {
  en: {
    title: 'Page not found - everything energy',
    heading: '404 - Something went wrong!',
    home: 'Go home',
    back: 'Go back',
    faqs: 'All FAQs',
  },
  es: {
    title: 'Página no encontrada - everything energy',
    heading: '404 - Página no encontrada',
    home: 'Volver al inicio',
    back: 'Volver',
    faqs: 'Todas las preguntas frecuentes',
  },
});

function link(href, text, className) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  if (className) a.className = className;
  return a;
}

/** The page the visitor came from, when it's another page of this site. */
function previousPage() {
  try {
    const { origin, pathname, search } = new URL(document.referrer);
    const here = window.location.pathname;
    return origin === window.location.origin && pathname !== here ? `${pathname}${search}` : null;
  } catch {
    return null;
  }
}

/**
 * The 404 page (404.html): the original site's "404 - Something went wrong!" heading, a link
 * home, "Go back" when the visitor came from another page of the site, the ZIP search and a
 * link to the FAQs. Spanish under /es/, English everywhere else.
 * @param {Element} main decorated main element
 */
export default async function decorate(main) {
  const prefix = localePrefix() || '/en';
  document.title = T.title;

  const section = main.querySelector(':scope > .section');
  if (!section) return;
  section.classList.add('error-page-section');

  const heading = document.createElement('h1');
  heading.textContent = T.heading;

  const actions = document.createElement('p');
  actions.className = 'button-container error-page-actions';
  actions.append(link(`${prefix}/`, T.home, 'button'));
  const back = previousPage();
  if (back) actions.append(link(back, T.back, 'button secondary'));

  const faqs = document.createElement('p');
  faqs.className = 'error-page-faqs';
  faqs.append(link(`${prefix}/faqs`, T.faqs));

  const content = document.createElement('div');
  content.className = 'default-content-wrapper error-page-content';
  content.append(heading, actions, await buildZipSearch(), faqs);
  section.replaceChildren(content);
}
