import { getMetadata, toClassName } from './aem.js';
import { getLocale } from './locale.js';
import { entriesSettled } from './structured-content.js';
import { loadProvider, pageProviderPath, sameProvider } from './providers.js';

/*
 * JSON-LD generated from page content.
 *
 * Organization and WebSite JSON-LD for every page comes from the `json-ld` column of the
 * metadata sheet, and a page can author its own in its Metadata block (for example the
 * About pages). The pipeline renders both into the HTML. This module adds what can be read
 * off the rendered page:
 * - FAQPage for the questions shown by the FAQ templates and blocks
 * - BlogPosting for blog posts, from the page metadata
 * - Product + Offer for each plan card, listed on a CollectionPage
 * - Organization for the provider a provider page is about, from its provider entry
 * Authored JSON-LD wins: nothing is generated for a type the page already has (for providers:
 * an Organization with the provider's name, since every page has the site's Organization).
 */

const LD_JSON = 'script[type="application/ld+json"]';
const ANSWER_ELEMENTS = 'p, ul, ol, h3, h4, h5, h6';
const SCHEMA = 'https://schema.org';

const typesOf = (node) => [node['@type']].flat();
const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
const absolute = (url) => (url ? new URL(url, window.location.href).href : undefined);
const ref = (node) => (node?.['@id'] ? { '@id': node['@id'] } : undefined);

/** Nodes of the authored JSON-LD in the head: objects, arrays and @graph entries. */
function authoredNodes() {
  return [...document.head.querySelectorAll(`${LD_JSON}:not([data-generated])`)]
    .flatMap((script) => {
      try {
        return [JSON.parse(script.textContent)].flat();
      } catch {
        // invalid authored JSON-LD is left as is for validators to report
        return [];
      }
    })
    .flatMap((node) => (Array.isArray(node['@graph']) ? node['@graph'] : [node]));
}

/** What every generated page node shares: address, name, language and site. */
function pageNode(type, main, site) {
  const canonical = document.head.querySelector('link[rel="canonical"]')?.href;
  const heading = main.querySelector('h1');
  return {
    '@context': SCHEMA,
    '@type': type,
    url: canonical || `${window.location.origin}${window.location.pathname}`,
    name: heading ? text(heading) : document.title,
    inLanguage: getLocale() || 'en',
    ...(ref(site.website) && { isPartOf: ref(site.website) }),
  };
}

/* FAQPage */

/** Plain-text answer: one paragraph per element, list items on their own lines. */
function answerText(elements) {
  return elements
    .filter((el) => el.matches(ANSWER_ELEMENTS))
    .map((el) => (el.matches('ul, ol')
      ? [...el.querySelectorAll(':scope > li')].map(text).join('\n')
      : text(el)))
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Questions and answers shown on the page, from every FAQ layout the site has.
 * @param {Element} main decorated main element
 * @returns {{ name: string, answer: string }[]}
 */
function faqEntries(main) {
  const entries = [];
  const add = (question, answerElements) => {
    const name = text(question);
    const answer = answerText(answerElements);
    if (name && answer) entries.push({ name, answer });
  };

  // faq-category template: one article per question
  main.querySelectorAll('.faq-category-item').forEach((item) => {
    const h2 = item.querySelector(':scope > h2');
    if (h2) add(h2, [...item.children].filter((el) => el !== h2));
  });

  // faq-question template: the page is one question, answered below the byline
  const article = main.querySelector('.faq-question-article .default-content-wrapper');
  const h1 = article?.querySelector(':scope > h1');
  if (h1) {
    add(h1, [...article.children].filter((el) => el !== h1 && !el.matches('.faq-question-byline')));
  }

  // details-faq block (English FAQs landing page)
  main.querySelectorAll('.details-faq-list > li').forEach((li) => {
    const question = li.querySelector('.details-faq-question');
    const answer = li.querySelector('.details-faq-answer');
    if (question && answer) add(question, [...answer.children]);
  });

  // faq-accordion block (Spanish FAQs landing page)
  main.querySelectorAll('.faq-accordion details').forEach((details) => {
    const summary = details.querySelector(':scope > summary');
    if (summary) add(summary, [...details.children].filter((el) => el !== summary));
  });

  return entries;
}

function faqPage(main, site) {
  const entries = faqEntries(main);
  if (!entries.length) return null;
  return {
    ...pageNode('FAQPage', main, site),
    mainEntity: entries.map(({ name, answer }) => ({
      '@type': 'Question',
      name,
      acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
  };
}

/* BlogPosting */

/**
 * "2023-06-27" -> "2023-06-27T00:00:00-05:00": Google wants a time and timezone. Posts carry
 * only a date, so it's read as midnight in Houston (Central time, with daylight saving).
 */
function centralDateTime(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const zone = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', timeZoneName: 'longOffset' })
    .formatToParts(new Date(`${date}T12:00:00Z`))
    .find((part) => part.type === 'timeZoneName')?.value;
  const offset = /^GMT[+-]\d{2}:\d{2}$/.test(zone || '') ? zone.slice(3) : 'Z';
  return `${date}T00:00:00${offset}`;
}

/** Whether a metadata value is also visible in the page's main content. */
function shownOnPage(main, value) {
  const squash = (s) => s.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
  return !!value && squash(main.textContent).includes(squash(value));
}

/*
 * Only what the post shows: crawlers and agents trust the page over the markup when the two
 * disagree, so the metadata description, category and sharing image (og:image) are left out
 * unless the reader can see them too.
 */
function blogPosting(main, site) {
  if (toClassName(getMetadata('template')) !== 'blog-post') return null;
  const page = pageNode('BlogPosting', main, site);
  const date = centralDateTime(getMetadata('date'));
  const author = getMetadata('author');
  const description = getMetadata('description');
  const section = getMetadata('category');
  const image = [...main.querySelectorAll('img')].find((img) => !img.closest('aside'));
  const org = site.organization;
  // the site's posts are by "Everything Energy": point at the Organization entry
  const authorNode = author && author === org?.name
    ? ref(org)
    : author && { '@type': 'Person', name: author };
  return {
    ...page,
    headline: page.name,
    ...(shownOnPage(main, description) && { description }),
    ...(image && { image: absolute(image.getAttribute('src')) }),
    ...(date && { datePublished: date }),
    ...(authorNode && { author: authorNode }),
    ...(shownOnPage(main, section) && { articleSection: section }),
    mainEntityOfPage: page.url,
    ...(ref(org) && { publisher: ref(org) }),
  };
}

/* Product + Offer */

/** One Product per rendered plan card (authored or built from the plans sheet). */
function planProduct(card) {
  const name = text(card.querySelector('.plan-name'));
  const cents = parseFloat((text(card.querySelector('.plan-rate')).match(/\d+(?:[.,]\d+)?/) || [])[0]?.replace(',', '.'));
  if (!name || !Number.isFinite(cents)) return null;
  const provider = text(card.querySelector('.plan-provider'));
  const description = [...card.querySelectorAll('.plan-term, .plan-desc, .plan-facts')]
    .map(text).filter(Boolean)
    .map((line) => (/[.!?]$/.test(line) ? line : `${line}.`))
    .join(' ');
  const logo = card.querySelector('.plan-logo');
  const enroll = card.querySelector('.plan-cta a:not(.plan-efl)');
  // rates are shown in cents per kWh; schema.org prices are in the currency unit
  const price = Number((cents / 100).toFixed(4));
  return {
    '@type': 'Product',
    name,
    ...(description && { description }),
    ...(logo && { image: absolute(logo.getAttribute('src')) }),
    ...(provider && { brand: { '@type': 'Brand', name: provider } }),
    offers: {
      '@type': 'Offer',
      price,
      priceCurrency: 'USD',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price,
        priceCurrency: 'USD',
        unitCode: 'KWH',
        referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'KWH' },
      },
      // the cards only list plans offered for the page's ZIP
      availability: 'https://schema.org/InStock',
      ...(enroll && { url: enroll.href }),
      ...(provider && { seller: { '@type': 'Organization', name: provider } }),
    },
  };
}

function plansPage(main, site) {
  const products = [...main.querySelectorAll('.plan-cards .plan-card')].map(planProduct).filter(Boolean);
  if (!products.length) return null;
  const page = pageNode('CollectionPage', main, site);
  const heading = main.querySelector('.plan-cards-intro h1, .plan-cards-intro h2');
  return {
    ...page,
    ...(heading && { name: text(heading) }),
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: products.length,
      itemListElement: products.map((item, i) => ({ '@type': 'ListItem', position: i + 1, item })),
    },
  };
}

/* Organization (provider pages) */

/** "(833) 577-2884" -> "+1-833-577-2884", the international form schema.org recommends. */
function telephone(phone) {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 10 ? `+1-${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}` : phone;
}

/**
 * The provider a provider page is about, from the entry its hero and contact band show:
 * name, introduction, logo and customer service number.
 */
async function providerOrganization(main, nodes) {
  const path = pageProviderPath();
  if (!path || !main.querySelector('.provider-hero:not(.landing, .areas)')) return null;
  const provider = await loadProvider(path);
  if (!provider) return null;
  const authored = nodes.some((node) => typesOf(node).includes('Organization') && sameProvider(node.name, provider.name));
  if (authored) return null;
  const canonical = document.head.querySelector('link[rel="canonical"]')?.href;
  const page = canonical || `${window.location.origin}${window.location.pathname}`;
  const tel = telephone(provider.phone);
  return {
    '@context': SCHEMA,
    '@type': 'Organization',
    '@id': `${page}#provider`,
    name: provider.name,
    ...(provider.description && { description: provider.description }),
    ...(provider.logo.src && { logo: provider.logo.src }),
    telephone: tel,
    contactPoint: { '@type': 'ContactPoint', telephone: tel, contactType: 'customer service' },
    mainEntityOfPage: page,
  };
}

function appendJsonLd(data, source) {
  const script = document.createElement('script');
  script.type = 'application/ld+json';
  script.dataset.generated = source;
  script.textContent = JSON.stringify(data);
  document.head.append(script);
}

/**
 * Adds the generated JSON-LD for the page. Call once the page's blocks are decorated.
 * @param {Element} main decorated main element
 */
export default async function decorateJsonLd(main) {
  if (!main) return;
  // FAQ questions and provider details from Structured Content entries render once they load
  await entriesSettled();
  const nodes = authoredNodes();
  const has = (...types) => nodes.some((node) => typesOf(node).some((t) => types.includes(t)));
  const find = (type) => nodes.find((node) => typesOf(node).includes(type));
  const site = { website: find('WebSite'), organization: find('Organization') };

  const generators = [
    ['faq', ['FAQPage'], faqPage],
    ['blog', ['BlogPosting', 'Article'], blogPosting],
    ['plans', ['Product', 'ItemList'], plansPage],
  ];
  generators.forEach(([source, types, build]) => {
    if (has(...types)) return;
    const data = build(main, site);
    if (data) appendJsonLd(data, source);
  });
  const provider = await providerOrganization(main, nodes);
  if (provider) appendJsonLd(provider, 'provider');
}
