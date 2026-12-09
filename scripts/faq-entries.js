import { getLocale } from './locale.js';

/*
 * FAQ questions stored as Structured Content (schema "faq-question": question, answer as rich
 * text, categories), one entry per question in /en/faq-entries/ and /es/faq-entries/. A question
 * and its translation share a file name, which is also the slug of its question page.
 *
 * Entries are read as JSON from the DA structured content delivery endpoint: previewed entries
 * on .aem.page and localhost, published entries everywhere else.
 */

const ENDPOINT = 'https://da-sc.adobeaem.workers.dev';
const SITE = 'adobedrago/nrg';
const ENTRY_PATH = /^\/(?:[a-z]{2}\/)?faq-entries\/[a-z0-9-]+$/;
// the rich-text subset the structured content editor stores
const RICH_TEXT = new Set(['P', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE',
  'STRONG', 'EM', 'U', 'S', 'DEL', 'CODE', 'SUP', 'SUB', 'BR', 'A']);

const entries = new Map();

function environment() {
  const { hostname } = window.location;
  return hostname.endsWith('.aem.page') || hostname === 'localhost' ? 'preview' : 'live';
}

/**
 * Path of the entry a link points to, e.g. "/en/faq-entries/what-is-a-tdsp", or null.
 * @param {string} href link href, relative or absolute
 */
export function entryPath(href) {
  try {
    const { pathname } = new URL(href, window.location.href);
    const path = pathname.replace(/\.html$/, '').replace(/\/$/, '');
    return ENTRY_PATH.test(path) ? path : null;
  } catch {
    return null;
  }
}

/** Path of the entry for a question page slug, in the page's language. */
export function entryPathForSlug(slug) {
  const locale = getLocale();
  return `${locale ? `/${locale}` : ''}/faq-entries/${slug}`;
}

/**
 * Loads an entry once per page.
 * @param {string} path entry path
 * @returns {Promise<{question: string, answer: string, categories?: string[]} | null>}
 *   null when the entry is missing, unpublished or incomplete
 */
export function loadFaqEntry(path) {
  if (!entries.has(path)) {
    entries.set(path, fetch(`${ENDPOINT}/${environment()}/${SITE}${path}`)
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((json) => (json?.data?.question && json.data.answer ? json.data : null))
      .catch(() => null));
  }
  return entries.get(path);
}

/** Resolves once every entry requested so far has loaded or failed. */
export function faqEntriesSettled() {
  return Promise.allSettled([...entries.values()]);
}

/**
 * The answer's rich text as nodes, keeping only the tags the editor stores and safe links.
 * @param {string} html
 * @returns {Node[]}
 */
export function answerNodes(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const walk = (parent) => [...parent.childNodes].forEach((node) => {
    if (node.nodeType === Node.COMMENT_NODE) { node.remove(); return; }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    walk(node);
    if (!RICH_TEXT.has(node.tagName)) { node.replaceWith(...node.childNodes); return; }
    [...node.attributes].forEach(({ name }) => {
      if (!(node.tagName === 'A' && ['href', 'title'].includes(name))) node.removeAttribute(name);
    });
    if (node.tagName === 'A' && /^\s*(javascript|data|vbscript):/i.test(node.getAttribute('href') || '')) {
      node.removeAttribute('href');
    }
  });
  walk(template.content);
  return [...template.content.childNodes];
}
