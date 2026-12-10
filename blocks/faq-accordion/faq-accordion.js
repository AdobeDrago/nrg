import { answerNodes, entryPath, loadFaqEntry } from '../../scripts/faq-entries.js';

/**
 * An item that is only a link to a Structured Content entry becomes that entry's question (h3)
 * and answer. The item is dropped if the entry is missing.
 */
async function resolveEntryItem(item) {
  const links = [...item.querySelectorAll('a')];
  if (links.length !== 1 || item.textContent.trim() !== links[0].textContent.trim()) return;
  const path = entryPath(links[0].href);
  if (!path) return;
  const entry = await loadFaqEntry(path);
  if (!entry) {
    (item.parentElement.children.length === 1 ? item.parentElement : item).remove();
    return;
  }
  const heading = document.createElement('h3');
  heading.textContent = entry.question;
  item.replaceChildren(heading, ...answerNodes(entry.answer));
}

/**
 * FAQ Accordion: each item is an h3 question followed by its answer, shown as a <details>.
 * An item can instead be just a link to a Structured Content entry
 * (/<lang>/faq-entries/<name>); written and linked items can be mixed.
 */
export default async function decorate(block) {
  block.classList.add('faq-accordion-block');
  await Promise.all([...block.querySelectorAll(':scope > div > div')].map(resolveEntryItem));
  const items = block.querySelectorAll(':scope > div > div');
  if (!items.length) {
    // no questions to show (for example every linked entry is missing)
    block.closest('.faq-accordion-wrapper')?.setAttribute('hidden', '');
    return;
  }
  items.forEach((item) => {
    const heading = item.querySelector('h3');
    const content = item.querySelector('p');
    if (heading && content) {
      const wrapper = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = heading.textContent;
      wrapper.append(summary);
      item.querySelectorAll('p, ul, ol').forEach((el) => wrapper.append(el));
      item.innerHTML = '';
      item.append(wrapper);
    }
  });
}
