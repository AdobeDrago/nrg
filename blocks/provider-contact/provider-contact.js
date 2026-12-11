import { loadProvider, pageProviderPath } from '../../scripts/providers.js';
import { uiText } from '../../scripts/ui-text.js';

// the placeholders sheet overrides these defaults (key 'provider-contact-call')
const T = uiText('provider-contact', {
  en: { call: 'Call us at {phone}.' },
  es: { call: 'Llámenos al {phone}.' },
});

function paragraph(...content) {
  const p = document.createElement('p');
  p.append(...content);
  return p;
}

/** Heading, lead-in sentence, hours (one line each) and the call line, from the entry. */
function applyProvider(block, provider) {
  const heading = document.createElement('h3');
  heading.textContent = provider.contactHeading
    || block.querySelector('h2, h3, h4')?.textContent.trim() || provider.name;
  const hours = provider.hours.flatMap((line, i) => (i ? [document.createElement('br'), line] : [line]));
  const phone = document.createElement('strong');
  phone.textContent = provider.phone;
  const [lead, tail = ''] = T.call.split('{phone}');
  block.replaceChildren(
    heading,
    ...(provider.contactText ? [paragraph(provider.contactText)] : []),
    ...(hours.length ? [paragraph(...hours)] : []),
    paragraph(lead, phone, tail),
  );
  block.dataset.providerEntry = provider.path;
}

/**
 * Provider contact band: eyebrow heading, copy and a "Call us at" line.
 * On a provider page the band shows the provider's entry (/<lang>/provider-entries/<page slug>).
 * The authored copy shows until the entry loads, and stays when there is no entry.
 */
export default function decorate(block) {
  const content = block.querySelector(':scope > div > div');
  if (content) block.replaceChildren(...content.children);

  const path = pageProviderPath();
  if (path) {
    loadProvider(path).then((provider) => {
      if (provider) applyProvider(block, provider);
    });
  }
}
