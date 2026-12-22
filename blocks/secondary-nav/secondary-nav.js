import { getMetadata } from '../../scripts/aem.js';
import { localePrefix } from '../../scripts/locale.js';

const normalizePath = (path) => path.replace(/\/(index)?$/, '') || '/';

/**
 * Loads the main menu links from the nav document (same source as the header),
 * leaving out the home link like the original.
 * @returns {Promise<HTMLAnchorElement[]>}
 */
async function navLinks() {
  const { loadFragment } = await import('../fragment/fragment.js');
  const navMeta = getMetadata('nav');
  const navPath = navMeta ? new URL(navMeta, window.location).pathname : `${localePrefix()}/nav`;
  const fragment = await loadFragment(navPath);
  const menuSection = fragment?.querySelectorAll(':scope > .section')[1];
  const home = normalizePath(`${localePrefix()}/`);
  return [...(menuSection?.querySelectorAll('ul a[href]') || [])]
    .filter((a) => normalizePath(new URL(a.href, window.location).pathname) !== home);
}

/**
 * Renders the secondary nav links into the block.
 * @param {Element} block
 * @param {HTMLAnchorElement[]} authored
 */
async function render(block, authored) {
  const links = authored.length ? authored : await navLinks();
  if (!links.length) return;

  const current = normalizePath(window.location.pathname);
  const list = document.createElement('ul');
  links.forEach((a) => {
    const href = a.getAttribute('href');
    if (!href) return;
    const link = document.createElement('a');
    link.href = href;
    link.textContent = a.textContent.trim();
    try {
      const url = new URL(link.href, window.location);
      const path = normalizePath(url.pathname);
      // highlight the current section, including its sub pages (e.g. /providers/reliant)
      if (url.origin === window.location.origin && (current === path || current.startsWith(`${path}/`))) {
        link.setAttribute('aria-current', 'page');
      }
    } catch {
      // ignore malformed authored href when checking current page highlight
    }
    const item = document.createElement('li');
    item.append(link);
    list.append(item);
  });
  if (!list.children.length) return;

  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', localePrefix() === '/es' ? 'Secundaria' : 'Secondary');
  nav.append(list);
  block.replaceChildren(nav);
}

/**
 * Secondary nav: desktop-only row of section links under the header,
 * matching the original's secondary-nav-cnt.
 * Authoring: an optional list of links; left empty, it reuses the main menu from the nav.
 */
export default async function decorate(block) {
  const authored = [...block.querySelectorAll('a[href]')];
  const desktop = window.matchMedia('(width >= 1024px)');
  if (authored.length || desktop.matches) {
    await render(block, authored);
    return;
  }
  block.textContent = '';
  desktop.addEventListener('change', (e) => {
    if (e.matches) render(block, authored);
  }, { once: true });
}
