import { getLocale } from './locale.js';
import { entryMediaUrl, loadEntry } from './structured-content.js';

/*
 * Electricity providers stored as Structured Content (schema "provider": code, name, logo,
 * description, phone, hours, contactHeading, contactText), one entry per provider in
 * /en/provider-entries/ and /es/provider-entries/. A provider and its translation share a file
 * name, which is also the slug of its provider page (/en/providers/reliant).
 * Published entries are listed in /provider-index.json (see helix-query.yaml).
 */

const INDEX = '/provider-index.json';
const PROVIDER_PAGE = /^\/(en|es)\/providers\/([a-z0-9-]+)\/?$/;

/** The entry language for the page: root pages use the English entries. */
const entryLocale = () => getLocale() || 'en';

/**
 * Loads a provider entry once per page.
 * @param {string} path entry path, e.g. "/en/provider-entries/reliant"
 * @returns {Promise<{code: string, name: string, logo: {src: string, alt: string},
 *   description: string, phone: string, hours: string[], contactHeading: string,
 *   contactText: string, path: string} | null>} null when the entry is missing or incomplete
 */
export function loadProvider(path) {
  return loadEntry(path, 'provider').then((entry) => {
    if (!entry?.code || !entry.name || !entry.phone) return null;
    const hours = [entry.hours].flat().map((line) => String(line || '').trim()).filter(Boolean);
    return {
      ...entry,
      code: String(entry.code).trim().toUpperCase(),
      logo: { src: entryMediaUrl(entry.logo?.src, path), alt: entry.logo?.alt || entry.name },
      hours,
      path,
    };
  });
}

/** Entry path for the provider page being viewed, or null on other pages. */
export function pageProviderPath() {
  const [, locale, slug] = window.location.pathname.match(PROVIDER_PAGE) || [];
  return slug ? `/${locale}/provider-entries/${slug}` : null;
}

let all;

/**
 * Every published provider in the page's language.
 * @returns {Promise<object[]>} provider entries (see loadProvider); empty when none load
 */
export function loadProviders() {
  if (!all) {
    const folder = `/${entryLocale()}/provider-entries/`;
    all = fetch(INDEX)
      .then((resp) => (resp.ok ? resp.json() : { data: [] }))
      .then(({ data = [] }) => Promise.all(data
        .map(({ path }) => path)
        .filter((path) => path?.startsWith(folder))
        .map(loadProvider)))
      .then((providers) => providers.filter(Boolean))
      .catch(() => []);
  }
  return all;
}

const squash = (name) => String(name || '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Whether two provider names refer to the same provider ("Reliant" and "Reliant Energy").
 * @param {string} a
 * @param {string} b
 */
export function sameProvider(a, b) {
  const [x, y] = [squash(a), squash(b)];
  return !!x && !!y && (x.includes(y) || y.includes(x));
}

/**
 * The provider of a plans sheet row: by its brand code, else by its provider name.
 * @param {object[]} providers from loadProviders
 * @param {{brand?: string, provider?: string}} plan
 */
export function providerOf(providers, plan) {
  const code = String(plan.brand || '').trim().toUpperCase();
  return (code && providers.find((p) => p.code === code))
    || providers.find((p) => squash(p.name) === squash(plan.provider))
    || providers.find((p) => sameProvider(p.name, plan.provider));
}

/**
 * Phone number as a tel: link target, e.g. "(833) 577-2884" -> "tel:+18335772884".
 * @param {string} phone
 */
export function telHref(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return `tel:+${digits.length === 10 ? `1${digits}` : digits}`;
}
