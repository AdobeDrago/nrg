const placeholderOrg = 'YOUR_ORG_ID@AdobeOrg';
const placeholderDatastream = 'YOUR_DATASTREAM_ID';

export default {
  // Empty selects the local cookie banner.
  oneTrustDomainId: '',
  // Replace Peter's placeholders with NRG's org and datastream IDs for Adobe Edge delivery.
  orgId: placeholderOrg,
  datastreamId: placeholderDatastream,
  simulateTracking: false,
  launchUrls: [
    // 'https://assets.adobedtm.com/YOUR_LAUNCH_URL.min.js',
  ],
  // Optional datastream, AEP dataset, Analytics report suite, and Target property overrides.
  edgeConfigOverrides: {
    // datastreamId: '...',
    // com_adobe_experience_platform: { datasets: { event: { datasetId: '...' } } },
    // com_adobe_analytics: { reportSuites: ['...'] },
    // com_adobe_target: { propertyToken: '...' },
  },
  onBeforeEventSend(payload) {
    // Add NRG's Target parameters and Analytics variables here.
    // eslint-disable-next-line no-underscore-dangle
    payload.data.__adobe.target ||= {};
    // eslint-disable-next-line no-underscore-dangle
    payload.data.__adobe.analytics ||= {};
  },
  groups: {
    necessary: 'C0001',
    analytics: 'C0002',
    personalization: 'C0003',
    advertising: 'C0004',
  },
};

export function shouldSimulateTracking(config, { hostname, search }) {
  const { simulateTracking, orgId, datastreamId } = config;
  if (simulateTracking) return true;
  if (hostname === 'localhost') return new URLSearchParams(search).get('simulateTracking') === '1';
  return hostname.endsWith('.aem.page') && (
    !orgId || orgId === placeholderOrg || !datastreamId || datastreamId === placeholderDatastream
  );
}
