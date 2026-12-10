import {
  initMartech, updateUserConsent, martechEager, martechLazy, martechDelayed, sendEvent,
  // eslint-disable-next-line import/no-relative-packages, import/no-unresolved
} from '../plugins/martech/src/index.js';
import { getMetadata } from './aem.js';
import config from './martech-config.js';

const pageViewType = 'web.webpagedetails.pageViews';
const menuToggleEvent = 'navigationMenuToggle';
const earlyMenuEvents = [];
const denied = { collect: false, personalize: false, share: false };
const allowsTarget = (consent) => !!(consent?.collect && consent.personalize);

let choice = null;
let applied = null;
let firstSnapshot;
const cmpReady = new Promise((resolve) => { firstSnapshot = resolve; });
let initialized;
let sdkReady = false;
let updates = Promise.resolve();
let targetPage;
let personalization;
let eagerPhase = false;
let eagerStarted = false;
let lazyReady = false;
let delayedPhase = false;
let launchStarted = false;
let reloading = false;
let pageCounted = false;
let viewPending = false;
let demo;

function reportError(error) {
  // eslint-disable-next-line no-console
  console.warn('NRG martech:', error);
}

function sendMenuToggle({ action, timestamp }) {
  sendEvent({ xdm: { eventType: menuToggleEvent, timestamp }, data: { menuAction: action } })
    .catch((error) => { if (choice?.collect) reportError(error); });
}

export function recordMenuToggle(action) {
  if (reloading || choice?.collect === false) return;
  const eventInfo = { action, timestamp: new Date().toISOString() };
  // ACDL exposes eventInfo to the debugger without merging it into later events' state.
  window.adobeDataLayer ||= [];
  window.adobeDataLayer.push({ event: menuToggleEvent, eventInfo });
  if (sdkReady) sendMenuToggle(eventInfo);
  else earlyMenuEvents.push(eventInfo);
}

function beforeSend(payload) {
  if (!choice?.collect || reloading) return false;
  if (payload.xdm?.eventType?.startsWith('decisioning.') && !allowsTarget(choice)) return false;
  if (config.onBeforeEventSend(payload) === false) return false;
  if (payload.xdm?.eventType === pageViewType) {
    if (pageCounted) return false;
    pageCounted = true;
  }
  return true;
}

// Keep Peter's explicit XDM page view. With pending consent Alloy can queue it until opt-in.
function sendPageView() {
  if (!lazyReady || pageCounted || viewPending || (choice && !applied?.collect)) return;
  const initialChoice = choice;
  viewPending = true;
  sendEvent({
    xdm: {
      eventType: pageViewType,
      web: { webPageDetails: { URL: window.location.href, name: document.title } },
    },
  }).catch((error) => {
    if (choice?.collect) reportError(error);
  }).finally(() => {
    viewPending = false;
    if (choice !== initialChoice && applied?.collect && !reloading) sendPageView();
  });
}

function runPhases() {
  if (reloading || document.prerendering || personalization === undefined) return;
  if (eagerPhase && !eagerStarted && (!personalization || allowsTarget(applied))) {
    eagerStarted = true;
    martechEager().catch(reportError);
  }
  sendPageView();
  if (delayedPhase && !launchStarted
    && (applied?.share || (!demo && !config.launchUrls.length))) {
    launchStarted = true;
    if (demo) {
      demo.recordDemoEvent('google-ads-floodlight');
      demo.recordDemoEvent('meta-pixel');
    } else {
      martechDelayed().catch(reportError);
    }
  }
}

function synchronizeConsent() {
  if (!sdkReady) return updates;
  const next = choice;
  updates = updates.then(async () => {
    if (choice !== next || reloading) return;
    await updateUserConsent(next || denied);
    if (choice !== next || reloading) return;
    applied = next;
    runPhases();
  }).catch(reportError);
  return updates;
}

export function applyConsent(next) {
  firstSnapshot();
  if (next?.collect === false) earlyMenuEvents.length = 0;
  const same = next && choice && next.collect === choice.collect
    && next.personalize === choice.personalize && next.share === choice.share
    && next.marketing === choice.marketing;
  if (next === choice || same || reloading) return updates;
  const unloadLaunch = launchStarted && !demo && config.launchUrls.length && !next?.share;
  choice = next;
  applied = null;
  // Target enablement is a plugin initialization option. Reconfigure on the saved choice.
  if ((targetPage && personalization !== undefined && personalization !== allowsTarget(next))
    || unloadLaunch) {
    reloading = true;
    window.location.reload();
    return updates;
  }
  return synchronizeConsent();
}

function markSdkReady() {
  if (sdkReady) return;
  sdkReady = true;
  if (choice) synchronizeConsent();
  earlyMenuEvents.splice(0).forEach(sendMenuToggle);
}

export function startMartech() {
  targetPage = !!getMetadata('target');
  window.martechUpdateConsent = applyConsent;
  initialized = (async () => {
    // On Target pages use the CMP's initial snapshot, including a returning visitor's choice.
    if (targetPage) await cmpReady;
    const localSimulation = window.location.hostname === 'localhost'
      && new URLSearchParams(window.location.search).get('simulateTracking') === '1';
    if (config.simulateTracking || localSimulation) {
      demo = await import('./martech-demo.js');
      demo.installDemoAlloy();
    }
    const enableTarget = targetPage && allowsTarget(choice);
    const overrides = { ...config.edgeConfigOverrides };
    if (!enableTarget) {
      overrides.com_adobe_target = { ...overrides.com_adobe_target, enabled: false };
    }
    personalization = enableTarget;
    await initMartech({
      orgId: config.orgId,
      datastreamId: config.datastreamId,
      defaultConsent: 'pending',
      edgeConfigOverrides: overrides,
      clickCollection: {
        eventGroupingEnabled: false,
        filterClickDetails: ({ clickedElement }) => !!choice?.collect && !reloading
          && !(window.innerWidth < 1024 && clickedElement?.closest?.('.header-menu-toggle, .header-menu-close'))
          && !clickedElement?.closest?.('.consent-demo, .cookie-preferences, #onetrust-consent-sdk'),
      },
      onBeforeEventSend: beforeSend,
    }, {
      alloyInstanceName: demo ? 'nrgDemoAlloy' : 'alloy',
      personalization: enableTarget,
      launchUrls: demo ? [] : config.launchUrls,
      trackPageView: false, // The explicit page view above owns this event.
      // recordMenuToggle submits this event to Alloy once, including while consent is pending.
      shouldProcessEvent: ({ event }) => event !== menuToggleEvent
        && !!choice?.collect && !reloading,
    });
    if (enableTarget) markSdkReady();
  })();
  initialized.catch(reportError);
  if (document.prerendering) {
    document.addEventListener('prerenderingchange', runPhases, { once: true });
  }
}

export function enableEagerMartech() {
  initialized.then(() => { eagerPhase = true; runPhases(); }).catch(reportError);
}

export function enableMartech() {
  initialized.then(martechLazy).then(() => {
    lazyReady = true;
    markSdkReady();
    runPhases();
  }).catch(reportError);
}

export function enableAdvertising() {
  delayedPhase = true;
  if (initialized) initialized.then(runPhases).catch(reportError);
}
