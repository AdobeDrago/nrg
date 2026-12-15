import { createOptimizedPicture } from '../../scripts/aem.js';

const MOBILE_MEDIA = '(width < 900px)';

/**
 * Combines the authored desktop and mobile images into one art-directed <picture>:
 * the mobile image's sources (scoped to MOBILE_MEDIA) come first, then the desktop
 * image's own responsive sources and <img>, so both keep their full-size renditions.
 */
function artDirected(desktop, mobile) {
  const picture = document.createElement('picture');
  const sourcesOf = (el) => (el.tagName === 'PICTURE' ? [...el.querySelectorAll('source')] : []);
  const mobileImg = mobile.tagName === 'IMG' ? mobile : mobile.querySelector('img');
  // remember the authored wrappers before their contents move into the new picture
  const leftovers = [desktop, mobile].map((el) => el.closest('p') || el);
  // media-bus pictures carry a min-width:600px rendition; on mobile only the smaller ones apply
  const mobileSources = sourcesOf(mobile).filter((s) => !s.media);
  if (!mobileSources.length) {
    const fallback = document.createElement('source');
    fallback.srcset = mobileImg.getAttribute('src');
    mobileSources.push(fallback);
  }
  mobileSources.forEach((s) => { s.media = MOBILE_MEDIA; picture.append(s); });
  picture.append(...sourcesOf(desktop), desktop.tagName === 'IMG' ? desktop : desktop.querySelector('img'));
  leftovers.forEach((el) => el.remove());
  return picture;
}

const fileName = (url) => new URL(url, window.location.href).pathname.split('/').pop();

/** Name, introduction and logo from the provider's entry. */
function applyProvider(block, provider) {
  const heading = block.querySelector('.provider-hero-title > :is(h1, h2)');
  if (heading) heading.textContent = provider.name;
  const intro = block.querySelector('.provider-hero-intro');
  if (intro && provider.description) {
    const p = document.createElement('p');
    p.textContent = provider.description;
    intro.replaceChildren(p);
  }
  const media = block.querySelector('.provider-hero-image');
  const img = media?.querySelector('img');
  if (media && provider.logo.src) {
    // the same image keeps its element, so the logo doesn't load twice
    if (img && fileName(img.getAttribute('src')) === fileName(provider.logo.src)) {
      img.alt = provider.logo.alt;
    } else {
      media.replaceChildren(createOptimizedPicture(provider.logo.src, provider.logo.alt, true));
    }
  }
  block.dataset.providerEntry = provider.path;
}

/**
 * Provider hero: optional back link, h1, intro copy and a logo/illustration.
 * Authoring: one row; cell 1 = [back link], heading, intro; cell 2 = image.
 * Without a back link the block renders the providers landing variant.
 * The `areas` variant adds the ZIP search; its image cell can hold two images,
 * desktop first and mobile second, and the mobile one is shown below 900px.
 * On a provider page the name, introduction and logo come from the provider's entry
 * (/<lang>/provider-entries/<page slug>). The authored copy shows until the entry loads, and
 * stays when there is no entry.
 */
export default async function decorate(block) {
  const cells = [...block.querySelectorAll(':scope > div > div')];
  const heading = block.querySelector('h1, h2');
  const images = [...block.querySelectorAll('picture, img:not(picture img)')];
  let picture = images[0];
  if (block.classList.contains('areas') && images.length > 1) picture = artDirected(images[0], images[1]);
  // back link: a paragraph link placed before the heading
  const back = [...block.querySelectorAll('p > a[href]')].find((a) => heading
    // eslint-disable-next-line no-bitwise -- compareDocumentPosition returns a bit mask
    && (heading.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_PRECEDING));

  const title = document.createElement('div');
  title.className = 'provider-hero-title';
  if (heading) title.append(heading);

  const media = document.createElement('div');
  media.className = 'provider-hero-image';
  if (picture) {
    media.append(picture);
    const img = picture.tagName === 'IMG' ? picture : picture.querySelector('img');
    if (img) {
      img.loading = 'eager';
      img.setAttribute('fetchpriority', 'high');
      if (!img.alt && heading) img.alt = heading.textContent.trim();
    }
  }

  const content = [];
  if (back) {
    back.className = 'provider-hero-back';
    back.removeAttribute('title');
    back.closest('p').remove();
    content.push(back);
  } else {
    block.classList.add('landing');
  }

  const intro = document.createElement('div');
  intro.className = 'provider-hero-intro';
  cells.forEach((cell) => {
    [...cell.children].forEach((el) => {
      if (el.textContent.trim()) intro.append(el);
    });
  });

  if (block.classList.contains('areas')) {
    const { buildZipSearch } = await import('../../scripts/zip-form.js');
    intro.append(await buildZipSearch());
  }

  content.push(title, media, intro);
  block.replaceChildren(...content);

  if (back && !block.classList.contains('areas')) {
    // not awaited: the entry loads alongside the rest of the page, off the LCP path
    import('../../scripts/providers.js')
      .then(({ loadProvider, pageProviderPath }) => {
        const path = pageProviderPath();
        return path ? loadProvider(path) : null;
      })
      .then((provider) => {
        if (provider) applyProvider(block, provider);
      })
      .catch(() => {});
  }
}
