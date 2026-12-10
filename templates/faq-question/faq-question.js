import { loadCSS } from '../../scripts/aem.js';
import decorateArticle from '../area-service/area-service.js';
import { localePrefix } from '../../scripts/locale.js';
import { answerNodes, entryPathForSlug, loadFaqEntry } from '../../scripts/faq-entries.js';

const ANSWER_ELEMENTS = 'p, ul, ol, h2, h3, h4, h5, h6';

/** Puts the entry's question in the h1 and its answer in place of the authored answer. */
function applyEntry(section, entry, path) {
  const content = section.querySelector('.default-content-wrapper');
  const h1 = content?.querySelector(':scope > h1');
  if (!h1) return;
  h1.textContent = entry.question;
  const anchor = content.querySelector(':scope > .faq-question-byline') || h1;
  const children = [...content.children];
  children.slice(children.indexOf(anchor) + 1)
    .filter((el) => el.matches(ANSWER_ELEMENTS))
    .forEach((el) => el.remove());
  anchor.after(...answerNodes(entry.answer));
  section.dataset.faqEntry = path;
}

/**
 * Single FAQ (question) layout — same article + sticky "Fetch plans" sidebar as the
 * area-service template, plus the "Posted on … by …" ("Publicado el … por …") byline under the h1.
 * The question and answer come from the page's Structured Content entry
 * (/<lang>/faq-entries/<page slug>). The authored copy shows until the entry loads, and stays
 * when there is no entry, so the page never renders empty.
 * @param {Element} main decorated main element
 */
export default async function decorate(main) {
  await loadCSS(`${window.hlx.codeBasePath}/templates/area-service/area-service.css`);
  // FAQ question pages share the FAQ wording of Fetch Plans and have no Popular Areas
  decorateArticle(main, { fetchPlans: 'fetch-plans-faq', popularAreas: null });
  const section = main.querySelector('.area-service-article');
  if (!section) return;
  section.classList.add('faq-question-article');
  const back = section.querySelector('.area-service-back');
  if (back) back.href = `${localePrefix()}/faqs`;
  const byline = section.querySelector('.default-content-wrapper h1 + p');
  if (byline && /^(posted on|publicado el)/i.test(byline.textContent.trim())) byline.classList.add('faq-question-byline');

  // not awaited: the entry loads alongside the rest of the page, off the LCP path
  const slug = window.location.pathname.split('/').filter(Boolean).pop();
  const path = entryPathForSlug(slug);
  loadFaqEntry(path).then((entry) => {
    if (entry) applyEntry(section, entry, path);
  });
}
