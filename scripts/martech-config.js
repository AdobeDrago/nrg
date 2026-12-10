export default {
  // Empty selects the local cookie banner. Adobe uses the real Web SDK with either CMP.
  oneTrustDomainId: '',
  // Replace Peter's placeholders with NRG's org and datastream IDs for Adobe Edge delivery.
  orgId: 'YOUR_ORG_ID@AdobeOrg',
  datastreamId: 'YOUR_DATASTREAM_ID',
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
