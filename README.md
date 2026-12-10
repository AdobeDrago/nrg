# Everything Energy

AEM Edge Delivery Services site for NRG's electricity plan comparison site (Texas & Pennsylvania)..

## Environments

| Environment | URL |
|---|---|
| Preview | https://main--everything-energy--AdobeDrago.aem.page/ |
| Live | https://main--everything-energy--AdobeDrago.aem.live/ |
| Document Authoring | https://da.live/#/AdobeDrago/everything-energy |
| GitHub | https://github.com/AdobeDrago/everything-energy |

## Update Notes

The [site update notes and working ZIP codes](docs/index.md) are ready for GitHub Pages.
To publish them, push the changes and select **Deploy from a branch**, **main**, and **/docs** in the repository's **Settings > Pages**.

For authors, [Adding a new provider](docs/adding-a-provider.html) walks through creating a provider page in DA, adding its plans to the plans sheet and publishing.

## Content Source

This site uses **DA (Document Authoring)** as the content source:
- Content is authored in **DA.live** (https://da.live/#/AdobeDrago/everything-energy)
- Mountpoint: `https://content.da.live/AdobeDrago/everything-energy`
- Content pages are HTML files managed through DA

## Local Development

1. Install the [AEM CLI](https://github.com/adobe/helix-cli): `npm install -g @adobe/aem-cli`
2. Start local dev server: `aem up` (opens browser at http://localhost:3000)
3. Open DA.live for content authoring

## OneTrust and Adobe tracking

On AEM preview (`*.aem.page`), the site uses the Adobe Client Data Layer and a simulated transport while either Adobe ID is blank or still a placeholder. The visitor’s banner choice controls when queued menu events are sent or discarded. Open DevTools Console and filter for `[consent-demo]` to see each action. Once both IDs are configured, preview uses Peter’s bundled Adobe Web SDK. To verify Edge delivery, grant Analytics in **Cookie preferences** and inspect the requests in Network.

The site initializes the plugin in the eager phase, runs its native Target and lazy data-layer hooks, and loads configured Launch containers in the delayed phase once advertising is allowed. The plugin’s automatic page-view option is disabled because Peter’s explicit page view owns that event. On pages with `target` metadata, the plugin handles fetching, applying, and reporting propositions when both collection and personalization are allowed. Changing that permission on a Target page reloads it so the plugin initializes with the saved choice. Withdrawing advertising after a container loads also reloads the page to release its listeners.

Set the integration values in [scripts/martech-config.js](scripts/martech-config.js).

To restart the demo in the same tab, open the current page with `?cmpreset` (or append `&cmpreset` to an existing query). The demo banner clears this tab’s saved cookie choice and returns to pending consent. The reset parameter disappears from the URL so the next refresh remembers your new choice. Use `?cookiebanner=1` to show the banner while keeping the saved choice. These shortcuts apply to the built-in demo banner.

To test the queue, open the AEM branch preview with placeholder IDs or [the local queue demo](http://localhost:3000/index?cookiebanner=1&simulateTracking=1) in a fresh private session. Set the viewport below 1024 px. Open DevTools Network, filter for `navigationMenuToggle`, and open and close the hamburger menu twice before choosing cookies. The Adobe Client Data Layer records each menu change immediately. The simulator makes zero menu requests until you enable **Analytics** in Cookie preferences, then makes four same-origin requests with actions `open`, `close`, `open`, and `close`, in order. Repeat in a fresh session using **Necessary only**, then grant Analytics from the footer. The earlier menu events are discarded. On localhost, omit `simulateTracking=1` to exercise the bundled Adobe SDK.

| Setting | Purpose |
| --- | --- |
| `oneTrustDomainId` | Empty selects the local banner. A OneTrust Test Mode ID selects the hosted banner and preference center on an approved preview domain. |
| `orgId`, `datastreamId` | Peter’s hardcoded placeholders. Replace with NRG’s Adobe IDs to verify Edge delivery with either banner. |
| `launchUrls` | Adobe Tags container URLs. Configure their rules to honor current OneTrust groups. Web SDK extensions should use the existing self-hosted `alloy` instance. |
| `onBeforeEventSend`, `edgeConfigOverrides` | Customize Target parameters, Analytics variables, datastream, datasets, report suites, and the Target property token. |
| `groups` | NRG’s category mapping. Advertising requires both `C0001` and `C0004` by default. |
| `simulateTracking` | Set to `true` to force simulated tracking. The default `false` allows AEM preview to select the transport using the Adobe IDs. |

## Style system and dark mode

Styling follows a layered token system. For the architecture, file map, DA examples and extension guidance, see the [style system guide](docs/style-system.md).

| Layer | File | Purpose |
|---|---|---|
| Palette and semantic roles | `styles/brand.css` | `--palette-*` colors, `--color-*` roles, type, spacing and layout scales |
| Page themes | `styles/themes.css` | The dark theme, which overrides semantic roles |
| Sections | `styles/sections.css`, `scripts/section-authoring.js` | Section Metadata: Container, Grid, Gap, Spacing, Color Scheme, Background, Align, Anchor |
| Blocks | `blocks/{name}/{name}.css` | Each block consumes semantic roles and owns its layout |

The existing look is the **light** theme. **Dark** follows the visitor's OS setting, and visitors can change it with the **Dark mode** switch in the header menu. To pin a page to one theme, set page Metadata `Theme` to `light` or `dark`.

## Blocks

| Block | Description |
|---|---|
| Hero | Full-width hero with background image and overlay text |
| Cards | Card grid with image + text |
| Columns | Multi-column layout |
| Fragment | Include content fragments |
| Header | Site navigation |
| Footer | Site footer |

## Sidekick

Install the [AEM Sidekick extension](https://www.aem.live/tools/sidekick/) and add this project:
- **URL**: https://github.com/AdobeDrago/everything-energy
