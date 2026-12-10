import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { alloyCalls, resetBrowserState } from './helpers.js';

const { loadScript, metadata } = vi.hoisted(() => ({ loadScript: vi.fn(), metadata: vi.fn() }));
vi.mock('../../../scripts/aem.js', () => ({
  getMetadata: metadata, loadScript, loadCSS: async () => {},
}));
vi.mock('../../../blocks/fragment/fragment.js', () => ({ loadFragment: async () => null }));

let config;
let tracking;
let consent;

beforeEach(async () => {
  resetBrowserState(['OneTrust', 'OptanonWrapper', 'OnetrustActiveGroups', 'nrgDemoAlloy']);
  sessionStorage.clear();
  window.hlx = { codeBasePath: '' };
  metadata.mockReset();
  loadScript.mockReset();
  config = (await import('../../../scripts/martech-config.js')).default;
  tracking = await import('../../../scripts/martech.js');
  consent = await import('../../../scripts/consent.js');
});
afterEach(() => vi.unstubAllGlobals());

function startPage() {
  tracking.startMartech();
  tracking.enableEagerMartech();
  tracking.enableMartech();
}

it.each([
  ['cmpreset', ['C0001', 'C0002']],
  ['cmpreset=1', ['C0001']],
])('resets a saved demo choice once with %s', async (flag, previousGroups) => {
  const { href } = window.location;
  const state = window.history.state;
  const key = 'nrg-martech-demo-v1';
  try {
    window.history.replaceState({ page: 'demo' }, '', `/en/?simulateTracking=1&${flag}#plans`);
    sessionStorage.setItem(key, JSON.stringify(previousGroups));
    sessionStorage.setItem('unrelated', 'keep');
    const publish = vi.fn();
    await consent.initConsent(publish);

    expect(publish.mock.calls).toEqual([[null]]);
    expect(document.querySelector('.consent-notice').hidden).toBe(false);
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(sessionStorage.getItem('unrelated')).toBe('keep');
    expect(window.location.search + window.location.hash).toBe('?simulateTracking=1#plans');
    expect(window.history.state).toEqual({ page: 'demo' });

    document.querySelector('[data-action="accept"]').click();
    document.querySelector('.consent-demo').remove();
    publish.mockClear();
    await consent.initConsent(publish);
    expect(publish.mock.calls).toEqual([[{ collect: true, personalize: true, share: true }]]);
    expect(document.querySelector('.consent-notice').hidden).toBe(true);
  } finally {
    window.history.replaceState(state, '', href);
  }
});

it('selects demo transport on AEM preview until both Adobe IDs are configured', async () => {
  const { shouldSimulateTracking } = await import('../../../scripts/martech-config.js');
  const preview = new URL('https://aem-martech--nrg--adobedrago.aem.page/en/');
  const realIds = { orgId: 'test@AdobeOrg', datastreamId: 'test-datastream' };
  expect(shouldSimulateTracking(config, preview)).toBe(true);
  expect(shouldSimulateTracking({ ...config, orgId: realIds.orgId }, preview)).toBe(true);
  expect(shouldSimulateTracking({ ...config, datastreamId: realIds.datastreamId }, preview)).toBe(true);
  expect(shouldSimulateTracking({ ...config, ...realIds }, preview)).toBe(false);
  expect(shouldSimulateTracking(config, new URL('https://example.com/?simulateTracking=1'))).toBe(false);
  expect(shouldSimulateTracking(config, new URL('http://localhost/?simulateTracking=1'))).toBe(true);
});

it('records one demo page view, counts clicks only while analytics is enabled, and gates ads', async () => {
  config.simulateTracking = true;
  startPage();
  const requests = [];
  vi.stubGlobal('fetch', async (url) => { requests.push(url.searchParams.get('event')); });
  await consent.initConsent(tracking.applyConsent);
  const form = document.querySelector('.consent-dialog form');
  form.elements.analytics.checked = true;
  form.dispatchEvent(new Event('submit', { cancelable: true }));
  await vi.waitFor(() => expect(requests).toEqual(['page-view']));
  const link = document.createElement('button');
  document.body.append(link);
  link.click();
  expect(requests).toEqual(['page-view', 'click']);
  document.querySelector('[data-action="reject"]').click();
  link.click();
  expect(requests).toEqual(['page-view', 'click']);
  form.elements.advertising.checked = true;
  form.dispatchEvent(new Event('submit', { cancelable: true }));
  tracking.enableAdvertising();
  await vi.waitFor(() => expect(requests).toEqual(['page-view', 'click', 'google-ads-floodlight', 'meta-pixel']));
});

it.each([true, false])('handles pending mobile menu events when analytics is granted: %s', async (grant) => {
  config.simulateTracking = true;
  const requests = [];
  vi.stubGlobal('fetch', async (url) => { requests.push(url); });
  startPage();
  await consent.initConsent(tracking.applyConsent);
  vi.stubGlobal('innerWidth', 390);
  const { default: decorateHeader } = await import('../../../blocks/header/header.js');
  const header = document.createElement('header');
  document.body.append(header);
  await decorateHeader(header);
  const toggle = header.querySelector('.header-menu-toggle');
  const close = header.querySelector('.header-menu-close');
  const sent = () => requests.filter((url) => url.searchParams.get('event') === 'navigationMenuToggle')
    .map((url) => url.searchParams.get('action'));
  toggle.click();
  close.click();
  toggle.click();
  await vi.waitFor(() => expect(window.adobeDataLayer?.getState).toBeTypeOf('function'));
  const observed = window.adobeDataLayer.filter((e) => e.event === 'navigationMenuToggle');
  expect(observed.map((e) => e.eventInfo.action)).toEqual(['open', 'close', 'open']);
  expect(sent()).toEqual([]);
  const form = document.querySelector('.consent-dialog form');
  const grantAnalytics = () => {
    form.elements.analytics.checked = true;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
  };
  if (grant) {
    grantAnalytics();
  } else {
    document.querySelector('[data-action="reject"]').click();
    await tracking.applyConsent({ collect: false, personalize: false, share: false });
    close.click();
    grantAnalytics();
  }
  await vi.waitFor(() => expect(requests.some((url) => url.searchParams.get('event') === 'page-view')).toBe(true));
  expect(sent()).toEqual(grant ? ['open', 'close', 'open'] : []);
  if (grant) close.click();
  else toggle.click();
  expect(sent()).toEqual(grant ? ['open', 'close', 'open', 'close'] : ['open']);
  expect(requests.some((url) => url.searchParams.get('event') === 'click')).toBe(false);
});

it('uses Peter’s Alloy, data layer, native link collection and explicit page view with the local banner', async () => {
  startPage();
  await consent.initConsent(tracking.applyConsent);
  await vi.waitFor(() => expect(alloyCalls('configure')).toHaveLength(1));
  const sdk = alloyCalls('configure')[0].options;
  expect(sdk).toMatchObject({ orgId: 'YOUR_ORG_ID@AdobeOrg', datastreamId: 'YOUR_DATASTREAM_ID', defaultConsent: 'pending' });
  expect(window.nrgDemoAlloy).toBeUndefined();
  expect(window.adobeDataLayer.getState).toBeTypeOf('function');
  expect(sdk.clickCollection.filterClickDetails({})).toBe(false);
  document.querySelector('[data-action="accept"]').click();
  await vi.waitFor(() => expect(alloyCalls('sendEvent')).toHaveLength(1));
  const [view] = alloyCalls('sendEvent');
  expect(view.options.xdm.eventType).toBe('web.webpagedetails.pageViews');
  expect(view.options.xdm.web.webPageDetails).toEqual({ URL: window.location.href, name: document.title });
  expect(sdk.clickCollection.filterClickDetails({})).toBe(true);
  window.adobeDataLayer.push({ event: 'nrg.test' });
  await vi.waitFor(() => expect(alloyCalls('sendEvent').some((e) => e.options.xdm.eventType === 'nrg.test')).toBe(true));
  document.querySelector('[data-action="reject"]').click();
  expect(sdk.clickCollection.filterClickDetails({})).toBe(false);
  await vi.waitFor(() => expect(alloyCalls('setConsent').at(-1).options.consent[0].value.collect.val).toBe('n'));
});

it('restores hosted consent and uses the native delayed loader for all configured Launch containers', async () => {
  Object.assign(config, {
    oneTrustDomainId: 'test', orgId: 'test@AdobeOrg', datastreamId: 'test',
    launchUrls: ['https://tags.example.invalid/a.js', 'https://tags.example.invalid/b.js'],
  });
  window.OnetrustActiveGroups = ',C0001,C0002,';
  loadScript.mockImplementation(async () => {
    window.OneTrust = { IsAlertBoxClosedAndValid: () => true, ToggleInfoDisplay: vi.fn() };
  });
  startPage();
  await consent.initConsent(tracking.applyConsent);
  await vi.waitFor(() => expect(alloyCalls('setConsent')).toHaveLength(1));
  tracking.enableAdvertising();
  window.OptanonWrapper();
  expect(document.querySelectorAll('script[src*="tags.example"]')).toHaveLength(0);
  const set = (...groups) => window.dispatchEvent(new CustomEvent('OneTrustGroupsUpdated', { detail: groups }));
  set('C0004');
  await vi.waitFor(() => expect(alloyCalls('setConsent')).toHaveLength(2));
  expect(alloyCalls('setConsent').at(-1).options.consent[0].value.share.val).toBe('n');
  set('C0001', 'C0004');
  await vi.waitFor(() => expect(document.querySelectorAll('script[src*="tags.example"]')).toHaveLength(2));
  expect(alloyCalls('sendEvent').filter((c) => c.options.xdm.eventType === 'web.webpagedetails.pageViews')).toHaveLength(1);
});

it('keeps tracking idle when the hosted CMP fails', async () => {
  config.oneTrustDomainId = 'test';
  loadScript.mockRejectedValueOnce(new Error('CMP unavailable'));
  startPage();
  await expect(consent.initConsent(tracking.applyConsent)).rejects.toThrow('CMP unavailable');
  await vi.waitFor(() => expect(alloyCalls('configure')).toHaveLength(1));
  expect(alloyCalls('sendEvent')).toHaveLength(0);
  expect(alloyCalls('setConsent')).toHaveLength(0);
  expect(document.querySelector('.consent-demo')).toBeNull();
});

it('honors a withdrawal while Adobe is starting and can count the first later grant', async () => {
  Object.assign(config, { oneTrustDomainId: 'test', orgId: 'test@AdobeOrg', datastreamId: 'test' });
  let configured;
  window.__alloyMockHandlers = {
    configure: () => new Promise((resolve) => { configured = resolve; }),
  };
  startPage();
  const analytics = { collect: true, personalize: false, share: false };
  tracking.applyConsent(analytics);
  await vi.waitFor(() => expect(configured).toBeTypeOf('function'));
  tracking.applyConsent({ ...analytics, collect: false });
  configured({});
  await vi.waitFor(() => expect(alloyCalls('setConsent')).toHaveLength(1));
  expect(alloyCalls('setConsent')[0].options.consent[0].value.collect.val).toBe('n');
  expect(alloyCalls('sendEvent')).toHaveLength(0);
  tracking.applyConsent(analytics);
  await vi.waitFor(() => expect(alloyCalls('sendEvent')).toHaveLength(1));
});

it('uses native eager Target rendering and proposition display, with one explicit page view', async () => {
  metadata.mockReturnValue('true');
  const proposition = { id: 'offer', scope: '__view__', scopeDetails: {}, items: [{ schema: 'https://ns.adobe.com/personalization/dom-action' }] };
  window.__alloyMockHandlers = {
    sendEvent: ({ type }) => (type === 'decisioning.propositionFetch' ? { propositions: [proposition] } : {}),
    applyPropositions: () => ({ propositions: [{ ...proposition, renderAttempted: true }] }),
  };
  document.body.innerHTML = '<main><div data-block-status="loaded"></div></main>';
  config.edgeConfigOverrides = { com_adobe_target: { propertyToken: 'test-property' } };
  config.onBeforeEventSend = (payload) => { payload.data.__adobe.analytics.eVar1 = 'test-value'; };
  startPage();
  tracking.applyConsent({ collect: true, personalize: true, share: false });
  await vi.waitFor(() => expect(alloyCalls('applyPropositions')).toHaveLength(1));
  const events = alloyCalls('sendEvent').map((call) => call.options);
  expect(events.filter((event) => event.type === 'decisioning.propositionFetch')).toHaveLength(1);
  expect(events.filter((event) => event.xdm.eventType === 'decisioning.propositionDisplay')).toHaveLength(1);
  expect(events.filter((event) => event.xdm.eventType === 'web.webpagedetails.pageViews')).toHaveLength(1);
  expect(events.every((event) => event.data.__adobe.analytics.eVar1 === 'test-value')).toBe(true);
  expect(alloyCalls('configure')[0].options.edgeConfigOverrides).toEqual(config.edgeConfigOverrides);
});

it('keeps Target disabled on a tagged page when only Analytics is permitted', async () => {
  metadata.mockReturnValue('true');
  startPage();
  tracking.applyConsent({ collect: true, personalize: false, share: false });
  await vi.waitFor(() => expect(alloyCalls('sendEvent')).toHaveLength(1));
  expect(alloyCalls('configure')[0].options.edgeConfigOverrides.com_adobe_target.enabled).toBe(false);
  expect(alloyCalls('sendEvent')[0].options.xdm.eventType).toBe('web.webpagedetails.pageViews');
});
