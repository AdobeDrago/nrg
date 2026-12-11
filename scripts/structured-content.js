/*
 * Structured Content entries, read as JSON from the DA structured content delivery endpoint:
 * previewed entries on .aem.page and localhost, published entries everywhere else.
 * An entry's JSON is { metadata: { schemaName }, data: { ...fields } }.
 */

const ENDPOINT = 'https://da-sc.adobeaem.workers.dev';
const SITE = 'adobedrago/nrg';

const entries = new Map();

function environment() {
  const { hostname } = window.location;
  return hostname.endsWith('.aem.page') || hostname === 'localhost' ? 'preview' : 'live';
}

/**
 * Loads an entry's data once per page.
 * @param {string} path entry path, e.g. "/en/provider-entries/reliant"
 * @param {string} schemaName the schema the entry must use
 * @returns {Promise<object|null>} the entry's fields, or null when the entry is missing,
 *   unpublished or uses another schema
 */
export function loadEntry(path, schemaName) {
  if (!entries.has(path)) {
    entries.set(path, fetch(`${ENDPOINT}/${environment()}/${SITE}${path}`)
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((json) => (json?.metadata?.schemaName === schemaName && json.data ? json.data : null))
      .catch(() => null));
  }
  return entries.get(path);
}

/** Resolves once every entry requested so far has loaded or failed. */
export function entriesSettled() {
  return Promise.allSettled([...entries.values()]);
}

/**
 * Absolute URL of an image an entry links to. Previewing an entry moves its images to the
 * site's media storage and stores them relative to the entry ("./media_1a2b.png").
 * @param {string} src image URL from the entry
 * @param {string} path entry path
 */
export function entryMediaUrl(src, path) {
  if (!src) return '';
  try {
    return new URL(src, `${window.location.origin}${path}`).href;
  } catch {
    return '';
  }
}
