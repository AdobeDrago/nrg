import {
  buildBlock, loadHeader, loadFooter, decorateIcons, decorateSections, decorateBlocks,
  decorateTemplateAndTheme, waitForFirstImage, loadSection, loadSections, loadCSS,
  getMetadata, toClassName,
} from './aem.js';
import { getLocale } from './locale.js';
import decoratePageTheme from './page-theme.js';
import decorateSectionAuthoring from './section-authoring.js';
import { loadUiText } from './ui-text.js';

export function moveAttributes(from, to, attributes) {
  const names = attributes || [...from.attributes].map(({ nodeName }) => nodeName);
  names.forEach((attr) => {
    const value = from.getAttribute(attr);
    if (value) { to?.setAttribute(attr, value); from.removeAttribute(attr); }
  });
}

export function moveInstrumentation(from, to) {
  moveAttributes(from, to, [...from.attributes].map(({ nodeName }) => nodeName).filter((attr) => attr.startsWith('data-aue-') || attr.startsWith('data-richtext-')));
}

async function loadFonts() {
  await loadCSS(`${window.hlx.codeBasePath}/styles/fonts.css`);
  try {
    if (!window.location.hostname.includes('localhost')) sessionStorage.setItem('fonts-loaded', 'true');
  } catch {
    // sessionStorage unavailable (e.g. private mode): fonts just load later next time
  }
}

const SECONDARY_NAV_TEMPLATES = ['blog-post', 'area-service', 'faq-category'];

/**
 * Blog posts and area of service pages get the secondary nav without authoring it on each page:
 * an empty block at the top of the first section (falls back to the main menu links).
 * Page main only: fragments (e.g. the nav the block itself loads) also run decorateMain,
 * and injecting there would recurse forever.
 */
function buildSecondaryNav(main) {
  if (main !== document.querySelector('body > main')) return;
  if (!SECONDARY_NAV_TEMPLATES.includes(toClassName(getMetadata('template')))) return;
  if (main.querySelector('.secondary-nav')) return;
  main.querySelector(':scope > div')?.prepend(buildBlock('secondary-nav', [['']]));
}

function buildAutoBlocks(main) {
  buildSecondaryNav(main);
}

/**
 * DA drops relative <img> sources on preview, so images kept in the code repo
 * (e.g. /icons/foo.png) are authored as a standalone link to the file.
 * Turns such links into images; the link text (if not the path) becomes the alt.
 */
function decorateImageLinks(main) {
  main.querySelectorAll('a[href*="/icons/"]').forEach((a) => {
    const url = new URL(a.href, window.location);
    if (!url.pathname.startsWith('/icons/') || !/\.(png|jpe?g|gif|webp|svg)$/i.test(url.pathname)) return;
    const parent = a.parentElement;
    if (parent.textContent.trim() !== a.textContent.trim()) return;
    const text = a.textContent.trim();
    const img = document.createElement('img');
    img.src = `${window.hlx.codeBasePath}${url.pathname}`;
    img.alt = text.includes('/icons/') ? '' : text;
    img.loading = 'lazy';
    a.replaceWith(img);
  });
}

function decorateButtons(main) {
  main.querySelectorAll('p a[href]').forEach((a) => {
    a.title = a.title || a.textContent;
    const p = a.closest('p');
    const text = a.textContent.trim();
    if (a.querySelector('img') || p.textContent.trim() !== text) return;
    try {
      if (new URL(a.href).href === new URL(text, window.location).href) return;
    } catch {
      // link text is not a URL: treat it as a normal label
    }
    const strong = a.closest('strong');
    const em = a.closest('em');
    if (!strong && !em) return;
    p.className = 'button-wrapper';
    a.className = 'button';
    if (strong && em) { a.classList.add('accent'); const outer = strong.contains(em) ? strong : em; outer.replaceWith(a); } else if (strong) { a.classList.add('primary'); strong.replaceWith(a); } else { a.classList.add('secondary'); em.replaceWith(a); }
  });
}

export function decorateMain(main) {
  decorateIcons(main);
  decorateImageLinks(main);
  buildAutoBlocks(main);
  decorateSections(main);
  decorateSectionAuthoring(main);
  decorateBlocks(main);
  decorateButtons(main);
}

const TEMPLATES = ['blog-post', 'area-service', 'faq-category', 'faq-question', 'error-page'];

/**
 * Loads /templates/{name}/{name}.css|js when the page has a known `template` metadata
 * and lets the template decorate the (already decorated) main element.
 * @param {Element} main
 */
async function loadTemplate(main) {
  const name = toClassName(getMetadata('template'));
  if (!TEMPLATES.includes(name)) return;
  try {
    const base = `${window.hlx.codeBasePath}/templates/${name}/${name}`;
    const [mod] = await Promise.all([import(`${base}.js`), loadCSS(`${base}.css`)]);
    if (mod.default) await mod.default(main);
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error(`failed to load template ${name}`, e);
  }
}

async function loadEager(doc) {
  document.documentElement.lang = getLocale() || 'en';
  // interface text from the placeholders sheet, loading alongside the page's own setup
  const uiText = loadUiText();
  decorateTemplateAndTheme();
  decoratePageTheme();
  const main = doc.querySelector('main');
  if (main) {
    decorateMain(main);
    const firstSection = main.querySelector('.section');
    const firstAssets = [];
    if (firstSection) {
      const lcpImg = firstSection.querySelector('img');
      if (lcpImg) {
        lcpImg.setAttribute('loading', 'eager');
        lcpImg.setAttribute('fetchpriority', 'high');
      }
      // start fetching first-section block assets in parallel with placeholders
      firstSection.querySelectorAll('div.block').forEach((b) => {
        const { blockName } = b.dataset;
        if (blockName) {
          const base = `${window.hlx.codeBasePath}/blocks/${blockName}/${blockName}`;
          firstAssets.push(loadCSS(`${base}.css`).catch(() => {}));
          firstAssets.push(import(`${base}.js`).catch(() => {}));
        }
      });
    }
    await Promise.all([uiText, ...firstAssets]);
    await loadTemplate(main);
    document.body.classList.add('appear');
    await loadSection(main.querySelector('.section'), waitForFirstImage);
  }
  try {
    if (window.innerWidth >= 900 || sessionStorage.getItem('fonts-loaded')) loadFonts();
  } catch {
    // sessionStorage unavailable: fonts load lazily instead
  }
}

async function loadLazy(doc) {
  loadHeader(doc.querySelector('header'));
  const main = doc.querySelector('main');
  await loadSections(main);
  const { hash } = window.location;
  const element = hash ? doc.getElementById(hash.substring(1)) : false;
  if (hash && element) element.scrollIntoView();
  loadFooter(doc.querySelector('footer'));
  import('./json-ld.js')
    .then(({ default: decorateJsonLd }) => decorateJsonLd(main))
    // eslint-disable-next-line no-console
    .catch((e) => console.error('failed to add JSON-LD', e));
  loadCSS(`${window.hlx.codeBasePath}/styles/lazy-styles.css`);
  loadFonts();
}

function loadDelayed() {
  window.setTimeout(() => import('./delayed.js'), 3000);
}

async function loadPage() {
  await loadEager(document);
  await loadLazy(document);
  loadDelayed();
}

loadPage();
