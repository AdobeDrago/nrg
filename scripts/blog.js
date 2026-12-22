import { getLocale, localePrefix } from './locale.js';
import { uiText } from './ui-text.js';

const STRINGS = {
  en: {
    allBlogs: 'All Blogs',
    postedOn: 'Posted on',
    by: 'by',
    minute: 'minute',
    minutes: 'minutes',
    second: 'second',
    seconds: 'seconds',
    mostRecent: 'Most recent',
    loadMore: 'Load more',
    zipIntroStrong: 'Enter your location',
    zipIntro: 'to find plans in your area',
    zipPlaceholder: 'Zip Code',
    zipSubmit: 'Fetch plans',
    zipError: 'Invalid zip code. Try again.',
  },
  es: {
    allBlogs: 'Todos los blogs',
    postedOn: 'Publicado el',
    by: 'por',
    minute: 'minuto',
    minutes: 'minutos',
    second: 'segundo',
    seconds: 'segundos',
    mostRecent: 'Más reciente',
    loadMore: 'Cargar más',
    zipIntroStrong: 'Ingresa tu ubicación',
    zipIntro: 'para encontrar planes en tu área',
    zipPlaceholder: 'Código postal',
    zipSubmit: 'Buscar planes',
    zipError: 'Código postal inválido. Inténtalo de nuevo.',
  },
};

/**
 * UI string for the current locale.
 * @param {string} key
 * @returns {string}
 */
export function t(key) {
  return uiText('blog', STRINGS)[key] || STRINGS.en[key] || key;
}

/** Path of the blog landing page for the current locale, e.g. '/en/blogs/'. */
export function blogsPath() {
  return `${localePrefix()}/blogs/`;
}

/**
 * Formats an ISO (YYYY-MM-DD) or Excel serial date like the original: "January 17, 2025".
 * @param {string|number} value
 * @returns {string}
 */
export function formatDate(value) {
  if (!value) return '';
  let date;
  if (/^\d+(\.\d+)?$/.test(String(value))) {
    date = new Date(Math.round((Number(value) - 25569) * 86400 * 1000));
  } else {
    date = new Date(`${String(value).slice(0, 10)}T12:00:00Z`);
  }
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString(getLocale() === 'es' ? 'es-US' : 'en-US', {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
  });
}

/**
 * Sortable timestamp for an ISO or Excel serial date.
 * @param {string|number} value
 * @returns {number}
 */
export function dateValue(value) {
  if (!value) return 0;
  if (/^\d+(\.\d+)?$/.test(String(value))) return (Number(value) - 25569) * 86400 * 1000;
  const time = Date.parse(String(value).slice(0, 10));
  return Number.isNaN(time) ? 0 : time;
}

/*
 * Blog posts come from page indexes. /blog-index.json (aem.live config service, index `blog`)
 * lists the posts; /query-index.json and the code-bus seed of migrated posts fill in until it is
 * set up. Rows are merged by path, later sources winning.
 */
export const BLOG_INDEX = '/blog-index.json';
export const QUERY_INDEX = '/query-index.json';
export const SEED = '/data/blog-posts.json';
export const DEFAULT_POST_SOURCES = [SEED, QUERY_INDEX, BLOG_INDEX];

async function fetchSheet(url) {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return [];
    const json = await resp.json();
    return Array.isArray(json.data) ? json.data : [];
  } catch (e) {
    return [];
  }
}

/**
 * Slug of a topic name: "Energy Saving Tips" -> "energy-saving-tips".
 * @param {string} name
 * @returns {string}
 */
export function slugify(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Topics of a post: its `category` is a comma-separated list of names.
 * @param {{category?: string}} post
 * @returns {{slug: string, name: string}[]} one per distinct topic
 */
export function postTopics(post) {
  const seen = new Set();
  return String(post?.category || '').split(',')
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => ({ slug: slugify(name), name }))
    .filter(({ slug }) => slug && !seen.has(slug) && seen.add(slug));
}

/**
 * Posts for the current locale, newest first.
 * @param {string[]} [sources] sheet / index URLs, merged in order
 * @returns {Promise<object[]>}
 */
export async function loadPosts(sources = DEFAULT_POST_SOURCES) {
  const base = blogsPath();
  const lists = await Promise.all(sources.map(fetchSheet));
  const posts = new Map();
  lists.flat().forEach((row) => {
    const path = (row.path || '').replace(/\/index$/, '/');
    if (!path.startsWith(base) || path === base || row.template === 'blog-index') return;
    const values = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== ''));
    posts.set(path, { ...posts.get(path), ...values, path });
  });
  return [...posts.values()]
    .filter((post) => post.title)
    .sort((a, b) => dateValue(b.date) - dateValue(a.date));
}

/**
 * Number of posts per topic slug. A post with several topics counts once under each.
 * @param {object[]} posts
 * @returns {Map<string, {count: number, name: string}>}
 */
export function countTopics(posts) {
  const counts = new Map();
  posts.forEach((post) => postTopics(post).forEach(({ slug, name }) => {
    const current = counts.get(slug) || { count: 0, name };
    counts.set(slug, { ...current, count: current.count + 1 });
  }));
  return counts;
}

/** Link to the blog listing filtered to one topic. */
export function topicHref(slug) {
  return `${blogsPath()}?category=${encodeURIComponent(slug)}`;
}
