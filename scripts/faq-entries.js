import { getLocale } from './locale.js';
import { loadEntry } from './structured-content.js';

/*
 * FAQ questions stored as Structured Content (schema "faq-question": question, answer as rich
 * text, categories), one entry per question in /en/faq-entries/ and /es/faq-entries/. A question
 * and its translation share a file name, which is also the slug of its question page.
 * Entries load through scripts/structured-content.js.
 */

const ENTRY_PATH = /^\/(?:[a-z]{2}\/)?faq-entries\/[a-z0-9-]+$/;
// the rich-text subset the structured content editor stores
const RICH_TEXT = new Set(['P', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE',
  'STRONG', 'EM', 'U', 'S', 'DEL', 'CODE', 'SUP', 'SUB', 'BR', 'A']);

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
  return loadEntry(path, 'faq-question')
    .then((entry) => (entry?.question && entry.answer ? entry : null));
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
