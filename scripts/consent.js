import { loadScript } from './aem.js';
import config from './martech-config.js';

let ready;
export const preferencesReady = new Promise((resolve) => { ready = resolve; });

function mapGroups(active) {
  const { groups } = config;
  const allowed = (id) => active.includes(groups.necessary) && active.includes(id);
  return {
    collect: allowed(groups.analytics),
    personalize: allowed(groups.personalization),
    share: allowed(groups.advertising),
  };
}

export async function initConsent(onChange) {
  // null distinguishes a visitor who hasn't chosen from an explicit rejection.
  const publish = (groups) => onChange(groups === null ? null : mapGroups(groups));
  if (!config.oneTrustDomainId) {
    const { default: showBanner } = await import('./consent-banner.js');
    const open = await showBanner(publish);
    ready(open);
    return;
  }

  function sync(event) {
    const sdk = window.OneTrust;
    if (typeof sdk?.IsAlertBoxClosedAndValid !== 'function') return;
    const active = Array.isArray(event?.detail) ? event.detail : (window.OnetrustActiveGroups || '').split(',');
    publish(sdk?.IsAlertBoxClosedAndValid?.() ? active : null);
    if (sdk?.ToggleInfoDisplay) ready(() => sdk.ToggleInfoDisplay());
  }
  const previousWrapper = window.OptanonWrapper;
  window.OptanonWrapper = function OptanonWrapper(...args) {
    if (typeof previousWrapper === 'function') previousWrapper.apply(this, args);
    sync();
  };
  window.addEventListener('OneTrustGroupsUpdated', sync);
  window.addEventListener('OTConsentApplied', sync);
  window.addEventListener('pageshow', sync);
  if (!window.OneTrust?.ToggleInfoDisplay) {
    await loadScript('https://cdn.cookielaw.org/scripttemplates/otSDKStub.js', {
      'data-domain-script': config.oneTrustDomainId,
      'data-document-language': 'true',
      charset: 'UTF-8',
    });
  }
  sync();
}
