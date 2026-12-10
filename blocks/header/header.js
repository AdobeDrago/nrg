import { getMetadata } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';
import { recordMenuToggle } from '../../scripts/martech.js';
import { getLocale, localePrefix, localizedHref } from '../../scripts/locale.js';
import { isThemeLocked, setPageTheme } from '../../scripts/page-theme.js';

const normalizePath = (path) => path.replace(/\/(index)?$/, '') || '/';

// UI text by locale; the root site uses English
const LABELS = {
  en: {
    call: (number) => `Call ${number}`,
    darkMode: 'Dark mode',
    menu: 'Menu',
    openMenu: 'Open menu',
    mainMenu: 'Main menu',
    close: 'Close',
    closeMenu: 'Close menu',
  },
  es: {
    call: (number) => `Llamar al ${number}`,
    darkMode: 'Modo oscuro',
    menu: 'Menú',
    openMenu: 'Abrir menú',
    mainMenu: 'Menú principal',
    close: 'Cerrar',
    closeMenu: 'Cerrar menú',
  },
};
const T = LABELS[getLocale()] || LABELS.en;

function buildBrand(section) {
  const link = section?.querySelector('a');
  const label = link?.textContent.trim() || 'Everything Energy';
  const brand = document.createElement('a');
  brand.className = 'header-logo';
  brand.href = link?.getAttribute('href') || `${localePrefix()}/`;
  const base = window.hlx.codeBasePath;
  brand.innerHTML = `<img class="logo-color" src="${base}/icons/logo.svg" alt="${label}" width="292" height="33">
    <img class="logo-white" src="${base}/icons/logo-white.svg" alt="${label}" width="292" height="33">
    <img class="logo-small" src="${base}/icons/nrg-logo-small.svg" alt="${label}" width="35" height="35">`;
  return brand;
}

function buildTools(section) {
  const tools = document.createElement('div');
  tools.className = 'header-tools';
  if (!section) return tools;

  const tel = section.querySelector('a[href^="tel:"]');
  if (tel) {
    const phone = document.createElement('a');
    phone.className = 'header-phone';
    phone.href = tel.getAttribute('href');
    phone.setAttribute('aria-label', T.call(tel.textContent.trim()));
    phone.innerHTML = `<i class="ico-tel" aria-hidden="true"></i><span>${tel.textContent.trim()}</span>`;
    tools.append(phone);
  }

  // language switch: links to the same page in the other locale
  const li = section.querySelector('li');
  if (li) {
    const target = getLocale() === 'es' ? 'en' : 'es';
    const lang = document.createElement('a');
    lang.className = 'header-lang';
    lang.href = localizedHref(target);
    lang.hreflang = target;
    lang.lang = target;
    lang.textContent = target === 'en' ? 'English' : li.firstElementChild?.textContent.trim() || 'Español';
    tools.append(lang);
  }
  return tools;
}

/** Light/dark switch for the visitor; hidden when the page pins a theme in its metadata. */
function buildThemeToggle() {
  if (isThemeLocked()) return null;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'header-theme-toggle';
  toggle.setAttribute('role', 'switch');
  toggle.innerHTML = `<span>${T.darkMode}</span>
    <span class="header-theme-toggle-track" aria-hidden="true"></span>`;
  const sync = () => toggle.setAttribute('aria-checked', document.documentElement.dataset.pageTheme === 'dark');
  toggle.addEventListener('click', () => {
    setPageTheme(toggle.getAttribute('aria-checked') === 'true' ? 'light' : 'dark');
  });
  document.addEventListener('ee:page-theme', sync);
  sync();
  return toggle;
}

function buildMenu(section, header, planLink) {
  const pill = document.createElement('div');
  pill.className = 'header-menu-pill';
  if (planLink) {
    const plan = document.createElement('a');
    plan.className = 'header-plan-link';
    plan.href = planLink.getAttribute('href');
    plan.textContent = planLink.textContent.trim();
    pill.append(plan);
  }
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'header-menu-toggle';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'header-menu');
  toggle.setAttribute('aria-label', T.openMenu);
  toggle.innerHTML = `<img class="logo-small" src="${window.hlx.codeBasePath}/icons/nrg-logo-small.svg" alt="" width="32" height="32">
    <i class="ico-hamburger" aria-hidden="true"></i><span>${T.menu}</span>`;

  const overlay = document.createElement('div');
  overlay.className = 'header-overlay-mask';
  overlay.hidden = true;

  const menu = document.createElement('nav');
  menu.id = 'header-menu';
  menu.className = 'header-menu';
  menu.setAttribute('aria-label', T.mainMenu);
  menu.hidden = true;

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'header-menu-close';
  close.innerHTML = `<span>${T.close}</span><i class="ico-close" aria-hidden="true"></i>`;
  close.setAttribute('aria-label', T.closeMenu);
  menu.append(close);

  const list = section?.querySelector('ul');
  if (list) {
    const current = normalizePath(window.location.pathname);
    list.querySelectorAll('a').forEach((a) => {
      a.className = '';
      a.removeAttribute('title');
      if (normalizePath(new URL(a.href, window.location).pathname) === current) {
        a.setAttribute('aria-current', 'page');
      }
    });
    menu.append(list);
  }
  const themeToggle = buildThemeToggle();
  if (themeToggle) menu.append(themeToggle);

  const focusables = () => [...menu.querySelectorAll('a[href], button')];

  const onKeydown = (e) => {
    if (e.key === 'Escape') {
      // eslint-disable-next-line no-use-before-define
      setOpen(false);
    } else if (e.key === 'Tab') {
      const items = focusables();
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  function setOpen(open) {
    toggle.setAttribute('aria-expanded', open);
    if (window.innerWidth < 1024) recordMenuToggle(open ? 'open' : 'close');
    toggle.setAttribute('aria-label', open ? T.closeMenu : T.openMenu);
    menu.hidden = !open;
    overlay.hidden = !open;
    header.classList.toggle('menu-open', open);
    document.body.style.overflowY = open ? 'hidden' : '';
    if (open) {
      document.addEventListener('keydown', onKeydown);
      (menu.querySelector('ul a') || close).focus();
    } else {
      document.removeEventListener('keydown', onKeydown);
      toggle.focus();
    }
  }

  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  close.addEventListener('click', () => setOpen(false));
  overlay.addEventListener('click', () => setOpen(false));

  const wrapper = document.createElement('div');
  wrapper.className = 'header-menu-wrapper';
  pill.append(toggle);
  wrapper.append(pill, overlay, menu);
  return wrapper;
}

export default async function decorate(block) {
  const navMeta = getMetadata('nav');
  const navPath = navMeta ? new URL(navMeta, window.location).pathname : `${localePrefix()}/nav`;
  const fragment = await loadFragment(navPath);
  const [brandSection, menuSection, toolsSection] = fragment
    ? fragment.querySelectorAll(':scope > .section') : [];

  const bar = document.createElement('div');
  bar.className = 'header-bar';
  const actions = document.createElement('div');
  actions.className = 'header-actions';
  const planLink = [...(toolsSection?.querySelectorAll('p > a:not([href^="tel:"])') || [])]
    .find((a) => !a.closest('li'));
  planLink?.closest('p').remove();
  actions.append(buildTools(toolsSection), buildMenu(menuSection, block, planLink));
  bar.append(buildBrand(brandSection), actions);

  // header sits on top of the hero gradient on small screens, like the original
  if (document.querySelector('main > .section:first-child .zip-hero')) document.body.classList.add('header-over-hero');

  block.textContent = '';
  block.append(bar);

  // like the original: once scrolled the bar turns into floating icons,
  // which slide away while scrolling down and come back when scrolling up
  let lastY = window.scrollY;
  const onScroll = () => {
    const y = window.scrollY;
    const height = block.offsetHeight;
    block.classList.toggle('scrolled', y >= height / 2);
    block.classList.toggle('hide-up', y > lastY && y > height / 4 && !block.classList.contains('menu-open'));
    lastY = y;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}
