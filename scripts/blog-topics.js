import { getLocale } from './locale.js';
import { entryMediaUrl, loadEntry } from './structured-content.js';
import { slugify, topicHref } from './blog.js';

/*
 * Blog topics stored as Structured Content (schema "blog-topic": title, description, icon, link,
 * order), one entry per topic in /en/blog-topic-entries/ and /es/blog-topic-entries/. A topic and
 * its translation share a file name, which is the topic's slug: the slug of the `category` names
 * posts carry ("Energy Saving Tips" -> energy-saving-tips).
 * Published entries are listed in /blogs/topics/category-index.json, index `blog-topics` in the
 * aem.live config service (see AGENTS.md, "Indexing").
 */

export const TOPIC_INDEX = '/blogs/topics/category-index.json';
export const TOPIC_SCHEMA = 'blog-topic';

/** The entry language for the page: root pages use the English entries. */
const entryLocale = () => getLocale() || 'en';

const iconSrc = (icon) => (typeof icon === 'string' ? icon : icon?.src);

/**
 * Loads a topic entry.
 * @param {string} path entry path, e.g. "/en/blog-topic-entries/energy-saving-tips"
 * @returns {Promise<{slug: string, title: string, description: string,
 *   icon: {src: string, alt: string}, link: string, order: number, path: string} | null>}
 *   null when the entry is missing, uses another schema or has no title
 */
export function loadTopic(path) {
  return loadEntry(path, TOPIC_SCHEMA).then((entry) => {
    const title = String(entry?.title || '').trim();
    if (!title) return null;
    const slug = slugify(path.split('/').pop());
    const order = Number.parseFloat(entry.order);
    return {
      slug,
      title,
      description: String(entry.description || '').trim(),
      icon: { src: entryMediaUrl(iconSrc(entry.icon), path), alt: entry.icon?.alt || '' },
      link: String(entry.link || '').trim() || topicHref(slug),
      order: Number.isFinite(order) ? order : Infinity,
      path,
    };
  });
}

let all;

/**
 * Every published topic in the page's language, in `order` then title order.
 * @returns {Promise<object[]>} topics (see loadTopic); empty when the index or entries are missing
 */
export function loadTopics() {
  if (!all) {
    const folder = `/${entryLocale()}/blog-topic-entries/`;
    all = fetch(TOPIC_INDEX)
      .then((resp) => (resp.ok ? resp.json() : { data: [] }))
      .then(({ data = [] }) => Promise.all(data
        .map(({ path }) => path)
        .filter((path) => path?.startsWith(folder))
        .map(loadTopic)))
      .then((topics) => topics
        .filter(Boolean)
        .sort((a, b) => (a.order - b.order) || a.title.localeCompare(b.title)))
      .catch(() => []);
  }
  return all;
}
