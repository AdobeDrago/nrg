import { fetchPlaceholders } from './placeholders.js';
import { getLocale } from './locale.js';

/*
 * Interface text authors can change. The placeholders sheet for the page's language
 * (/en/placeholders, /es/placeholders, /placeholders for root pages) overrides the text the code
 * ships with, which stays as the fallback. A sheet key is the component name and the text's key,
 * hyphenated: "zip-form-view-plans" is the zip-form "viewPlans" text. Values can hold {tokens}
 * that the code fills in, e.g. "Call {number}".
 */

let sheet = {};
let loading;

/** Loads the page's placeholders once; scripts.js waits for it before building the page. */
export function loadUiText() {
  if (!loading) {
    const locale = getLocale();
    loading = fetchPlaceholders(locale ? `/${locale}` : 'default')
      .then((placeholders) => { sheet = placeholders || {}; })
      .catch(() => {});
  }
  return loading;
}

const camel = (name) => name.replace(/-([a-z0-9])/g, (match, c) => c.toUpperCase());

/**
 * A component's text for the page's language: each value comes from the placeholders sheet when
 * it has the key, otherwise from the component's defaults.
 * @param {string} component sheet key prefix, e.g. "zip-form"
 * @param {{ en: object, es?: object }} table default text per language
 * @returns {object}
 */
export function uiText(component, table) {
  const defaults = table[getLocale()] || table.en;
  const prefix = camel(component);
  return new Proxy(defaults, {
    get(target, key) {
      if (typeof key !== 'string') return target[key];
      return sheet[`${prefix}${key[0].toUpperCase()}${key.slice(1)}`] || target[key];
    },
  });
}

/**
 * Fills {name} tokens in a text.
 * @param {string} text
 * @param {object} values
 */
export function fill(text, values = {}) {
  return String(text).replace(/\{(\w+)\}/g, (match, name) => (name in values ? values[name] : match));
}
