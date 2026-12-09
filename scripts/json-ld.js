import { getLocale } from './locale.js';

/*
 * JSON-LD generated from page content.
 *
 * Organization and WebSite JSON-LD for every page comes from the `json-ld` column of the
 * metadata sheet, and a page can author its own in its Metadata block (for example the
 * About pages). The pipeline renders both into the HTML. This module only adds what can be
 * read off the rendered page: FAQPage for the questions shown by the FAQ templates and
 * blocks. Authored JSON-LD wins: nothing is generated for a type the page already has.
 */

const LD_JSON = 'script[type="application/ld+json"]';
const ANSWER_ELEMENTS = 'p, ul, ol, h3, h4, h5, h6';

const typesOf = (node) => [node['@type']].flat();
const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();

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

function faqPage(main, entries, website) {
  const canonical = document.head.querySelector('link[rel="canonical"]')?.href;
  const heading = main.querySelector('h1');
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    url: canonical || `${window.location.origin}${window.location.pathname}`,
    name: heading ? text(heading) : document.title,
    inLanguage: getLocale() || 'en',
    ...(website?.['@id'] && { isPartOf: { '@id': website['@id'] } }),
    mainEntity: entries.map(({ name, answer }) => ({
      '@type': 'Question',
      name,
      acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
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
export default function decorateJsonLd(main) {
  if (!main) return;
  const nodes = authoredNodes();
  const has = (type) => nodes.some((node) => typesOf(node).includes(type));

  if (!has('FAQPage')) {
    const entries = faqEntries(main);
    const website = nodes.find((node) => typesOf(node).includes('WebSite'));
    if (entries.length) appendJsonLd(faqPage(main, entries, website), 'faq');
  }
}
