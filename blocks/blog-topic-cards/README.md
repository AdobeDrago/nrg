# Blog topic cards

A grid of blog topics. Each card shows the topic's title, description and icon, plus the number of posts in that topic, and links to the topic's posts (`/<locale>/blogs/?category=<slug>`, which the `blog-list` block filters on).

The block is index-driven: authors manage topics as Structured Content entries, and the counts come from the blog post index. Nothing about the topics is typed into the block itself.

## Authoring in DA

The block needs no rows. Optional config rows (two cells: key, value):

| Key | Value | Default |
|---|---|---|
| `topics` | Topic slugs or names to show, comma-separated | all topics |
| `index` | URL of the post index to count from | `/blog-index.json`, with `/query-index.json` and `/data/blog-posts.json` as fallbacks |
| `show empty` | `yes` to keep topics that have no posts | topics without posts are hidden |

```
+---------------------------+-----------------------------------+
| Blog Topic Cards                                              |
+---------------------------+-----------------------------------+
| topics                    | energy-saving-tips, smart-meters  |
+---------------------------+-----------------------------------+
```

Put the section heading above the block as default content.

## Topics: `blog-topic` Structured Content entries

One entry per topic, in `/en/blog-topic-entries/<slug>` and `/es/blog-topic-entries/<slug>`. The file name is the topic's slug, and the English and Spanish entries share it. The slug is the topic name as posts write it in their `category` metadata, lowercased, without accents, with hyphens between words: `Energy Saving Tips` → `energy-saving-tips`.

Schema `blog-topic`:

| Field | Type | Required | Notes |
|---|---|---|---|
| `title` | text | yes | Card heading. An entry without a title is skipped. |
| `description` | text | no | One or two sentences. |
| `icon` | image | no | Shown at 48×48. |
| `link` | text | no | Topic page. Default: `/<locale>/blogs/?category=<slug>`. |
| `order` | number | no | Cards sort by order, then by title; entries without an order come last. |

An entry is shown only once it is published (previewed is enough on `.aem.page` and localhost). Root pages use the English entries.

When no topic entries are published, the cards are built from the categories the posts carry, sorted by name, with no description or icon.

## Posts: `category` metadata

A post lists its topics in the `category` metadata, comma-separated: `Energy Saving Tips, Smart Meters`. A post counts once under each of its topics, so the counts can add up to more than the number of posts.

## Indexes (aem.live config service)

Both indexes are defined in the site's `query.yaml` in the aem.live config service, not in this repo (see AGENTS.md, "Indexing").

```yaml
  blog:
    include:
      - /blogs/**
      - /en/blogs/**
      - /es/blogs/**
    exclude:
      - /blogs/topics/**
      - /**/blogs/topics/**
    target: /blog-index.json
    properties:
      title:
        select: head > meta[property="og:title"]
        value: attribute(el, "content")
      description:
        select: head > meta[name="description"]
        value: attribute(el, "content")
      image:
        select: head > meta[property="og:image"]
        value: attribute(el, "content")
      date:
        select: head > meta[name="date"]
        value: attribute(el, "content")
      author:
        select: head > meta[name="author"]
        value: attribute(el, "content")
      category:
        select: head > meta[name="category"]
        value: attribute(el, "content")
      template:
        select: head > meta[name="template"]
        value: attribute(el, "content")
      lastModified:
        select: none
        value: dateValue(headers["last-modified"], "ddd, DD MMM YYYY hh:mm:ss GMT")

  blog-topics:
    include:
      - /en/blog-topic-entries/**
      - /es/blog-topic-entries/**
    target: /blogs/topics/category-index.json
    properties:
      lastModified:
        select: none
        value: dateValue(headers["last-modified"], "ddd, DD MMM YYYY hh:mm:ss GMT")
```

Also add `/**/blog-topic-entries/**` to the `exclude` lists of the `default` and `search` indexes.

Sample rows:

```jsonc
// /blog-index.json
{ "path": "/en/blogs/8-creative-ways-to-stay-warm-in-winter", "title": "8 Creative Ways to Stay Warm in Winter",
  "date": "2025-01-17", "category": "Energy Saving Tips", "template": "blog-post", "image": "/en/blogs/media_….jpg" }
// /blogs/topics/category-index.json
{ "path": "/en/blog-topic-entries/energy-saving-tips", "lastModified": "1734739200" }
```

## Code

- `scripts/blog-topics.js`: `loadTopics()` reads the topic index, keeps the entries in the page's locale and loads each one with `loadEntry(path, 'blog-topic')`.
- `scripts/blog.js`: `loadPosts()`, `postTopics()`, `countTopics()`, `slugify()`, `topicHref()`, shared with `blog-list`.
- Placeholders sheet keys: `blog-topic-cards-post-count` (`{count} posts`) and `blog-topic-cards-post-count-one` (`1 post`).
