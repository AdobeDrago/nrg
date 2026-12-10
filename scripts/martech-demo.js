// Keep the plugin's real lifecycle and XDM payloads, with a local transport in demo mode.
export function recordDemoEvent(name, action) {
  const url = new URL(`${window.hlx.codeBasePath}/scripts/consent-demo.json`, window.location.href);
  if (url.origin !== window.location.origin) return;
  url.searchParams.set('event', name);
  if (action) url.searchParams.set('action', action);
  fetch(url, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(() => {});
}

export function installDemoAlloy() {
  let options;
  let consent;
  const pending = [];

  function logMenuEvent(status, args) {
    if (args.xdm?.eventType === 'navigationMenuToggle') {
      // eslint-disable-next-line no-console
      console.info('[consent-demo]', status, 'navigationMenuToggle', args.data.menuAction);
    }
  }

  function send(args) {
    const xdm = { ...args.xdm };
    xdm.eventType ||= args.type;
    const data = { ...args.data };
    if (options.onBeforeEventSend({ xdm, data }) === false) return;
    const names = {
      'web.webpagedetails.pageViews': 'page-view',
      'web.webinteraction.linkClicks': 'click',
      'decisioning.propositionFetch': 'target',
      navigationMenuToggle: 'navigationMenuToggle',
    };
    if (names[xdm.eventType]) {
      recordDemoEvent(names[xdm.eventType], data.menuAction);
      logMenuEvent('sent locally', args);
    }
  }

  window.nrgDemoAlloy = async (command, args) => {
    if (command === 'configure') options = args;
    if (command === 'setConsent') {
      [consent] = args.consent;
      pending.splice(0).forEach(({ event, resolve }) => {
        if (consent.value.collect.val === 'y') send(event);
        else logMenuEvent('discarded', event);
        resolve({});
      });
    }
    if (command === 'sendEvent') {
      if (!consent) {
        logMenuEvent('queued', args);
        return new Promise((resolve) => { pending.push({ event: args, resolve }); });
      }
      if (consent.value.collect.val === 'y') send(args);
    }
    return {};
  };
  document.addEventListener('click', (event) => {
    const element = event.target.closest?.('a[href], button');
    if (!element) return;
    if (!options?.clickCollection.filterClickDetails({ clickedElement: element })) return;
    window.nrgDemoAlloy('sendEvent', { xdm: { eventType: 'web.webinteraction.linkClicks' } });
  });
}
