import { readBlockConfig } from '../../scripts/aem.js';
import { uiText, fill } from '../../scripts/ui-text.js';
import {
  DEFAULT_POST_SOURCES, countTopics, loadPosts, slugify, topicHref,
} from '../../scripts/blog.js';
import { loadTopics } from '../../scripts/blog-topics.js';

/*
 * Blog topic cards: one card per blog topic with the number of posts in it.
 * Topics come from the `blog-topic` Structured Content entries (scripts/blog-topics.js), counts
 * from the blog post index. Without topic entries, the topics are the categories posts carry.
 */

const STRINGS = {
  en: { postCount: '{count} posts', postCountOne: '1 post' },
  es: { postCount: '{count} artículos', postCountOne: '1 artículo' },
};

const text = () => uiText('blog-topic-cards', STRINGS);

const list = (value) => String(value || '').split(',').map(slugify).filter(Boolean);

/** Topics from the posts' categories, for when there are no topic entries. */
function topicsFromCounts(counts) {
  return [...counts.entries()]
    .map(([slug, { name }]) => ({
      slug, title: name, description: '', icon: { src: '', alt: '' }, link: topicHref(slug),
    }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

function buildCard(topic, count) {
  const li = document.createElement('li');
  li.className = 'blog-topic-card';
  li.dataset.topic = topic.slug;

  const link = document.createElement('a');
  link.href = topic.link;

  if (topic.icon.src) {
    const img = document.createElement('img');
    img.src = topic.icon.src;
    img.alt = topic.icon.alt;
    img.width = 48;
    img.height = 48;
    img.loading = 'lazy';
    img.className = 'blog-topic-card-icon';
    link.append(img);
  }

  const title = document.createElement('h3');
  title.className = 'blog-topic-card-title';
  title.textContent = topic.title;
  link.append(title);

  if (topic.description) {
    const desc = document.createElement('p');
    desc.className = 'blog-topic-card-description';
    desc.textContent = topic.description;
    link.append(desc);
  }

  if (count !== undefined) {
    const strings = text();
    const total = document.createElement('p');
    total.className = 'blog-topic-card-count';
    total.textContent = count === 1 ? strings.postCountOne : fill(strings.postCount, { count });
    link.append(total);
  }

  li.append(link);
  return li;
}

/**
 * Optional config rows: `topics` (topic slugs or names to show, comma-separated; default all),
 * `index` (post index URL; default the blog index with its fallbacks), `show empty` (yes to keep
 * topics without posts).
 * @param {Element} block
 */
export default async function decorate(block) {
  const config = readBlockConfig(block);
  block.textContent = '';

  const sources = config.index ? [config.index] : DEFAULT_POST_SOURCES;
  const [entries, posts] = await Promise.all([loadTopics(), loadPosts(sources)]);
  const counts = countTopics(posts);
  const hasCounts = posts.length > 0;

  let topics = entries.length ? entries : topicsFromCounts(counts);
  const only = list(config.topics);
  if (only.length) topics = topics.filter(({ slug }) => only.includes(slug));
  const showEmpty = /^(yes|true|on)$/i.test(String(config['show-empty'] || ''));
  if (hasCounts && !showEmpty) topics = topics.filter(({ slug }) => counts.has(slug));
  if (!topics.length) return;

  const ul = document.createElement('ul');
  ul.className = 'blog-topic-cards-list';
  topics.forEach((topic) => {
    ul.append(buildCard(topic, hasCounts ? counts.get(topic.slug)?.count || 0 : undefined));
  });
  block.append(ul);
}
