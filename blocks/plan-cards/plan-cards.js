import { createOptimizedPicture } from '../../scripts/aem.js';
import { localePrefix } from '../../scripts/locale.js';
import { fill, uiText } from '../../scripts/ui-text.js';
import {
  loadProviders, providerOf, sameProvider, telHref,
} from '../../scripts/providers.js';

const RATE = /^\$|\d\s*(cents|¢)|\/\s*kwh/i;
const TERM = /\b\d+[\s-]*(month|mo|year|yr)s?\b|\bterm\b/i;
const DATA_PATH = '/data/plans.json?sheet=zips&sheet=plans';

// UI text by locale; the root site uses English
const LABELS = {
  en: {
    bestValue: 'Best Value',
    choose: 'Choose this plan',
    efl: 'Electricity Facts Label',
    filter: 'Filter plans',
    allPlans: 'All plans',
    countOne: '1 plan',
    count: '{count} plans',
    rate: '{price} cents/kWh',
    monthToMonth: 'Month to month',
    term: '{months}-month {type} term',
    typeFixed: 'fixed',
    typeVariable: 'variable',
    typeIndexed: 'indexed',
    estimate: 'Est. {amount}/mo at 1,000 kWh',
    renewable: '{pct}% renewable',
    title: 'Electricity Plans for ZIP {zip}',
    home: 'Home',
    sorry: 'Sorry we currently do not offer residential electricity products in your area.',
    areas: 'Go to our {link} page to see which areas are covered.',
    areasLink: 'Areas of Service',
  },
  es: {
    bestValue: 'Mejor relación calidad-precio',
    choose: 'Elegir este plan',
    efl: 'Etiqueta de datos de electricidad',
    filter: 'Filtrar planes',
    allPlans: 'Todos los planes',
    countOne: '1 plan',
    count: '{count} planes',
    rate: '{price} centavos/kWh',
    monthToMonth: 'Mes a mes',
    term: 'Tarifa {type} por {months} meses',
    typeFixed: 'fija',
    typeVariable: 'variable',
    typeIndexed: 'indexada',
    estimate: 'Aprox. {amount}/mes con 1,000 kWh',
    renewable: '{pct}% renovable',
    title: 'Planes de electricidad para el código postal {zip}',
    home: 'Inicio',
    sorry: 'Lo sentimos, actualmente no ofrecemos productos de electricidad residencial en tu área.',
    areas: 'Visita nuestra página de {link} para ver qué áreas cubrimos.',
    areasLink: 'Áreas de servicio',
  },
};
// the placeholders sheet overrides these defaults (keys 'plan-cards-<key>')
const T = uiText('plan-cards', LABELS);

const LOGO_WIDTH = '260'; // shown at up to 130px wide; 2x for high-density screens

/**
 * Takes the authored provider logos out of the block: any row holding only images.
 * They stand in for a provider whose entry doesn't load; each image's alt text names its
 * provider (e.g. "Reliant"), matched against the plan's provider.
 * @returns {{src: string, alt: string}[]}
 */
function takeLogos(block) {
  const logos = [];
  [...block.querySelectorAll(':scope > div')]
    .filter((row) => row.querySelector('img') && !row.textContent.trim())
    .forEach((row) => {
      row.querySelectorAll('img').forEach((img) => logos.push({ src: img.getAttribute('src'), alt: img.alt }));
      row.remove();
    });
  return logos;
}

function el(className, text, tag = 'div') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function safeHref(url) {
  if (!url) return '';
  try {
    const parsed = new URL(url, window.location.href);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : '';
  } catch {
    return '';
  }
}

function buttonLink(href, text, className = 'plan-button') {
  const a = document.createElement('a');
  a.href = href;
  a.className = className;
  a.textContent = text;
  return a;
}

function wrapRow(card, badge) {
  const row = document.createElement('div');
  row.className = 'plan-cards-row';
  const cell = document.createElement('div');
  if (badge?.trim()) {
    row.classList.add('featured');
    cell.dataset.badge = badge.trim();
  }
  cell.append(card);
  row.append(cell);
  return row;
}

/** Turns an authored card cell into structured card markup. */
function decorateAuthored(block) {
  const [intro, ...rows] = block.querySelectorAll(':scope > div');
  intro?.classList.add('plan-cards-intro');

  rows.forEach((row, i) => {
    const cell = row.querySelector(':scope > div');
    if (!cell) return;
    row.classList.add('plan-cards-row');
    if (i === 0) {
      row.classList.add('featured');
      cell.dataset.badge = T.bestValue;
    }

    const card = document.createElement('div');
    card.className = 'plan-card';
    const heading = cell.querySelector('h2, h3, h4');
    if (heading) card.append(el('plan-name', heading.textContent.trim()));

    const link = cell.querySelector('a');
    const extras = [];
    cell.querySelectorAll('p').forEach((p) => {
      const text = p.textContent.trim();
      if (!text || p.querySelector('a')) return;
      if (!card.querySelector('.plan-rate') && RATE.test(text)) card.append(el('plan-rate', text));
      else if (!card.querySelector('.plan-term') && TERM.test(text)) card.append(el('plan-term', text));
      else extras.push(text);
    });

    // first remaining line is the provider, the rest describe the plan
    const [provider, ...desc] = extras;
    if (provider) card.append(el('plan-provider', provider));
    desc.forEach((text) => card.append(el('plan-desc', text)));

    if (link) {
      const cta = el('plan-cta', '');
      cta.append(buttonLink(link.href, link.textContent.trim() || T.choose));
      card.append(cta);
    }

    cell.replaceChildren(card);
  });
}

function tokens(value) {
  return String(value || '').split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);
}

/**
 * A plan's zip column lists `*`, ZIPs, or region keys (the ZIP row's state or utility),
 * so one row can cover every TX ZIP or one TDSP territory.
 */
function matchesZip(value, zip, zipInfo) {
  const keys = [zip, zipInfo?.state, zipInfo?.utility]
    .filter(Boolean)
    .map((k) => k.trim().toLowerCase());
  return tokens(value).some((v) => v === '*' || keys.includes(v));
}

function focusTags(plan) {
  return String(plan.searchFocus || '').split(',').map((t) => t.trim()).filter(Boolean);
}

function termLabel(plan) {
  const months = parseInt(plan.termMonths, 10);
  if (!months) return T.monthToMonth;
  // the sheets name plan types in either language ("fixed", "fijado")
  const raw = String(plan.planType || 'fixed').trim().toLowerCase();
  let key = raw;
  if (raw.startsWith('fix') || raw.startsWith('fij')) key = 'fixed';
  else if (raw.startsWith('variab')) key = 'variable';
  else if (raw.startsWith('index')) key = 'indexed';
  const types = { fixed: T.typeFixed, variable: T.typeVariable, indexed: T.typeIndexed };
  return fill(T.term, { months, type: types[key] || raw });
}

/**
 * @param {object} plan plans sheet row
 * @param {object[]} providers provider entries (scripts/providers.js)
 * @param {{src: string, alt: string}[]} logos authored logos, for providers without an entry
 */
function buildDataCard(plan, providers, logos) {
  const card = document.createElement('div');
  card.className = 'plan-card';
  const provider = providerOf(providers, plan);
  const logo = provider?.logo.src
    ? provider.logo
    : logos.find((l) => sameProvider(l.alt, plan.provider));
  if (logo) {
    const breakpoints = [{ width: LOGO_WIDTH }];
    const alt = logo.alt || provider?.name || plan.provider || '';
    const picture = createOptimizedPicture(logo.src, alt, false, breakpoints);
    const img = picture.querySelector('img');
    img.className = 'plan-logo';
    img.width = 130;
    img.height = 64;
    card.append(picture);
  }
  card.append(el('plan-name', plan.planName, 'h3'));
  if (plan.priceKwh) card.append(el('plan-rate', fill(T.rate, { price: String(plan.priceKwh).trim() })));
  card.append(el('plan-term', termLabel(plan)));
  if (plan.provider) card.append(el('plan-provider', plan.provider));
  if (plan.highlight) card.append(el('plan-desc', plan.highlight));

  const facts = [];
  const estimate = String(plan.monthlyEst1000 || '').trim();
  // {amount} includes the currency sign, so the sheet text reads "Est. {amount}/mo at 1,000 kWh"
  if (estimate) facts.push(fill(T.estimate, { amount: `$${estimate}` }));
  const renewable = String(plan.renewablePct || '').trim();
  if (parseInt(renewable, 10) > 0) facts.push(fill(T.renewable, { pct: renewable }));
  if (facts.length) card.append(el('plan-facts', facts.join(' · ')));
  const tags = focusTags(plan);
  if (tags.length) {
    const ul = document.createElement('ul');
    ul.className = 'plan-tags';
    tags.forEach((tag) => ul.append(el('', tag, 'li')));
    card.append(ul);
  }

  const cta = el('plan-cta', '');
  const enroll = safeHref(plan.enrollUrl);
  if (enroll) cta.append(buttonLink(enroll, T.choose));
  const efl = safeHref(plan.eflUrl);
  if (efl) {
    const link = buttonLink(efl, T.efl, 'plan-efl');
    link.target = '_blank';
    link.rel = 'noopener';
    cta.append(link);
  }
  if (cta.children.length) card.append(cta);
  if (provider) {
    // the provider's customer service number and hours, from its provider entry
    const contact = el('plan-contact', '');
    const tel = document.createElement('a');
    tel.href = telHref(provider.phone);
    tel.textContent = provider.phone;
    contact.append(tel, ...provider.hours.map((line) => el('', line, 'span')));
    card.append(contact);
  }
  return card;
}

/** searchFocus chips: single-select filter over the rendered cards. */
function buildFilters(rows, plans) {
  const all = [...new Set(plans.flatMap(focusTags))].sort();
  if (all.length < 2) return null;
  const bar = document.createElement('div');
  bar.className = 'plan-cards-filters';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', T.filter);
  const status = el('plan-cards-count', '');
  status.setAttribute('aria-live', 'polite');
  const apply = (tag) => {
    let shown = 0;
    rows.forEach((row, i) => {
      const hit = !tag || focusTags(plans[i]).includes(tag);
      row.hidden = !hit;
      if (hit) shown += 1;
    });
    status.textContent = fill(shown === 1 ? T.countOne : T.count, { count: shown });
    bar.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.tag || '') === (tag || ''))));
  };
  ['', ...all].forEach((tag) => {
    const btn = el('', tag || T.allPlans, 'button');
    btn.type = 'button';
    if (tag) btn.dataset.tag = tag;
    btn.addEventListener('click', () => apply(btn.getAttribute('aria-pressed') === 'true' ? '' : tag));
    bar.append(btn);
  });
  bar.append(status);
  apply('');
  return bar;
}

/** No plans for the ZIP: the original's hero-pending-results (back home, apology, areas link). */
function renderEmpty(block) {
  block.classList.add('no-results');
  const hero = document.createElement('div');
  hero.className = 'plan-cards-pending';

  const back = document.createElement('a');
  back.className = 'plan-cards-back';
  back.href = `${localePrefix()}/`;
  back.innerHTML = '<i class="ico-back-top" aria-hidden="true"></i>';
  back.append(T.home);

  const text = el('plan-cards-pending-text', '');
  text.append(el('', T.sorry, 'h1'));
  const intro = el('plan-cards-pending-intro', '');
  const [lead, tail = ''] = T.areas.split('{link}');
  const linkText = T.areasLink;
  const p = el('', lead, 'p');
  const areas = document.createElement('a');
  areas.href = `${localePrefix()}/areas-of-service/`;
  areas.textContent = linkText;
  p.append(areas, tail);
  intro.append(p);
  text.append(intro);

  hero.append(back, text);
  block.replaceChildren(hero);
}

function renderPlans(block, zip, zipInfo, plans, providers, logos) {
  const intro = block.querySelector(':scope > div');
  const heading = intro?.querySelector('h1, h2, h3');
  const title = zipInfo?.headline || fill(T.title, { zip });
  const introCell = document.createElement('div');
  introCell.className = 'plan-cards-intro';
  introCell.append(el('', title, 'h2'));
  const lead = [...(intro?.querySelectorAll('p') || [])].find((p) => p.textContent.trim() && p !== heading);
  if (lead) introCell.append(el('', lead.textContent.trim(), 'p'));
  const rows = plans.map((plan) => wrapRow(buildDataCard(plan, providers, logos), plan.badge));
  const filters = buildFilters(rows, plans);
  block.replaceChildren(introCell, ...(filters ? [filters] : []), ...rows);
}

async function loadData() {
  const resp = await fetch(`${localePrefix()}${DATA_PATH}`);
  if (!resp.ok) throw new Error(`plans data ${resp.status}`);
  const json = await resp.json();
  return { zips: json.zips?.data || [], plans: json.plans?.data || [] };
}

export default async function decorate(block) {
  const logos = takeLogos(block);
  const zip = new URLSearchParams(window.location.search).get('zip')?.trim();
  if (!zip || !/^\d{5}$/.test(zip)) {
    decorateAuthored(block);
    return;
  }

  // provider entries load alongside the plans data
  const providers = loadProviders();
  let data;
  try {
    data = await loadData();
  } catch {
    // data source unavailable: keep the authored plans
    decorateAuthored(block);
    return;
  }

  const zipInfo = data.zips.find((row) => tokens(row.zip).includes(zip));
  const plans = data.plans
    .filter((plan) => plan.planName && matchesZip(plan.zip, zip, zipInfo))
    .sort((a, b) => (parseFloat(a.sort) || 0) - (parseFloat(b.sort) || 0));

  if (!plans.length) renderEmpty(block);
  else renderPlans(block, zip, zipInfo, plans, await providers, logos);
  // the authored title describes the sample ZIP; name the one searched instead
  document.title = zipInfo?.headline?.trim() || fill(T.title, { zip });
}
