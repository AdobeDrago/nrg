import {
  initMartech,
  updateUserConsent,
  martechEager,
  martechLazy,
  martechDelayed,
  sendEvent,
  // eslint-disable-next-line import/no-relative-packages, import/no-unresolved
} from '../plugins/martech/src/index.js';
import {
  buildBlock,
  loadHeader,
  loadFooter,
  decorateIcons,
  decorateSections,
  decorateBlocks,
  decorateTemplateAndTheme,
  waitForFirstImage,
  loadSection,
  loadSections,
  loadCSS,
  getMetadata,
  toClassName,
} from './aem.js';
import { getLocale } from './locale.js';
import decoratePageTheme from './page-theme.js';
import decorateSectionAuthoring from './section-authoring.js';

const DATASTREAM_ID = 'YOUR_DATASTREAM_ID';
const ORG_ID = 'YOUR_ORG_ID@AdobeOrg';
const LAUNCH_URLS = [
  // 'https://assets.adobedtm.com/YOUR_LAUNCH_URL.min.js',
];

export function moveAttributes(from, to, attributes) {
  const names = attributes || [...from.attributes].map(({ nodeName }) => nodeName);
  names.forEach((attr) => {
    const value = from.getAttribute(attr);
    if (value) {
      to?.setAttribute(attr, value);
      from.removeAttribute(attr);
    }
  });
}

export function moveInstrumentation(from, to) {
  moveAttributes(
    from,
    to,
    [...from.attributes]
      .map(({ nodeName }) => nodeName)
      .filter((attr) => attr.startsWith('data-aue-') || attr.startsWith('data-richtext-'))
  );
}

async function loadFonts() {
  await loadCSS(`${window.hlx.codeBasePath}/styles/fonts.css`);
  try {
    if (!window.location.hostname.includes('localhost'))
      sessionStorage.setItem('fonts-loaded', 'true');
  } catch {
    // sessionStorage unavailable (e.g. private mode): fonts just load later next time
  }
}

let resolveConsent;
const isConsentGiven = new Promise((resolve) => {
  resolveConsent = resolve;
});

window.OptanonWrapper = function OptanonWrapper() {
  const { OnetrustActiveGroups } = window;
  const hasConsent =
    !!OnetrustActiveGroups &&
    (OnetrustActiveGroups.includes('C0002') || OnetrustActiveGroups.includes('C0004'));
  resolveConsent(hasConsent);

  // DEMO: simple boolean consent on live changes.
  // PRODUCTION: remove this block if using the consent.onetrust listener in loadLazy.
  if (window.OneTrust) {
    window.OneTrust.OnConsentChanged(() => {
      const { OnetrustActiveGroups: groups } = window;
      const consented = !!groups && (groups.includes('C0002') || groups.includes('C0004'));
      window.martechUpdateConsent(consented);
    });
  }
};
// Demo/dev fallback: resolve consent immediately if OneTrust never loads
// Remove this block when real OneTrust is wired up on a production site
setTimeout(() => resolveConsent(true), 0);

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
    if (!url.pathname.startsWith('/icons/') || !/\.(png|jpe?g|gif|webp|svg)$/i.test(url.pathname))
      return;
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
    if (strong && em) {
      a.classList.add('accent');
      const outer = strong.contains(em) ? strong : em;
      outer.replaceWith(a);
    } else if (strong) {
      a.classList.add('primary');
      strong.replaceWith(a);
    } else {
      a.classList.add('secondary');
      em.replaceWith(a);
    }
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

const TEMPLATES = ['blog-post', 'area-service', 'faq-category', 'faq-question'];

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
  window.martechUpdateConsent = updateUserConsent;
  const martechLoadedPromise = initMartech(
    // The WebSDK config
    // Documentation: https://experienceleague.adobe.com/en/docs/experience-platform/web-sdk/commands/configure/overview#configure-js
    {
      datastreamId: DATASTREAM_ID,
      orgId: ORG_ID,
      defaultConsent: 'pending',
      isConsentGiven,
      onConsentDefault: false,
      onBeforeEventSend: (payload) => {
        // set custom Target params
        // see doc at https://experienceleague.adobe.com/en/docs/platform-learn/migrate-target-to-websdk/send-parameters#parameter-mapping-summary
        // eslint-disable-next-line no-underscore-dangle
        payload.data.__adobe.target ||= {};

        // set custom Analytics params
        // see doc at https://experienceleague.adobe.com/en/docs/analytics/implementation/aep-edge/data-var-mapping
        // eslint-disable-next-line no-underscore-dangle
        payload.data.__adobe.analytics ||= {};
      },

      // set custom datastream overrides
      // see doc at:
      // - https://experienceleague.adobe.com/en/docs/experience-platform/web-sdk/commands/datastream-overrides
      // - https://experienceleague.adobe.com/en/docs/experience-platform/datastreams/overrides
      edgeConfigOverrides: {
        // Override the datastream id
        // datastreamId: '...'
        // Override AEP event datasets
        // com_adobe_experience_platform: {
        //   datasets: {
        //     event: {
        //       datasetId: '...'
        //     }
        //   }
        // },
        // Override the Analytics report suites
        // com_adobe_analytics: {
        //   reportSuites: ['...']
        // },
        // Override the Target property token
        // com_adobe_target: {
        //   propertyToken: '...'
        // }
      },
    },
    // The library config
    {
      launchUrls: LAUNCH_URLS,
      personalization: !!getMetadata('target') && isConsentGiven,
    }
  );

  decorateTemplateAndTheme();
  decoratePageTheme();
  const main = doc.querySelector('main');
  if (main) {
    decorateMain(main);
    await loadTemplate(main);
    document.body.classList.add('appear');
    await Promise.all([
      martechLoadedPromise.then(martechEager),
      loadSection(main.querySelector('.section'), waitForFirstImage),
    ]);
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
  await martechLazy();

  // PRODUCTION (granular consent): uncomment and adjust category IDs to match
  // your OneTrust config. Remove the OnConsentChanged block in OptanonWrapper above.
  //
  // window.addEventListener('consent.onetrust', (ev) => {
  //   const groups = ev.detail;
  //   updateUserConsent({
  //     collect:     groups.includes('C0002'), // Performance Cookies
  //     personalize: groups.includes('C0003'), // Functional Cookies
  //     share:       groups.includes('C0008'), // Targeted Advertising
  //   });
  // });

  sendEvent({
    xdm: {
      eventType: 'web.webpagedetails.pageViews',
      web: {
        webPageDetails: {
          URL: window.location.href,
          name: document.title,
        },
      },
    },
  });
}

function loadDelayed() {
  window.setTimeout(() => {
    martechDelayed();
    import('./delayed.js');
  }, 3000);
}

async function loadPage() {
  await loadEager(document);
  await loadLazy(document);
  loadDelayed();
}

loadPage();
