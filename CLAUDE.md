# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Claude Code-specific behavior
- Hooks are configured in .claude/settings.json (a SessionStart hook runs `npm install` to turn on the git hooks).
- Workflow-specific instructions live in .claude/skills/.
- If AGENTS.md and this file conflict, AGENTS.md wins for project rules.

## Commands
- `npx -y @adobe/aem-cli up`: local server at http://localhost:3000 (local code, previewed content).
- `npm run lint` (ESLint airbnb-base + Stylelint standard), `npm run lint:fix`. CI (`.github/workflows/main.yaml`) runs only `npm ci && npm run lint`.
- Lint one file: `npx eslint blocks/plan-cards/plan-cards.js` / `npx stylelint blocks/plan-cards/plan-cards.css`.
- There are no tests. Check changes in the browser against `localhost:3000` or `https://{branch}--nrg--adobedrago.aem.page/`.
- Imports need the `.js` extension (`import/extensions` rule).
- Commit messages, when drafting one for the user: Conventional Commits, `<type>(<scope>): <subject>`. The subject is all lowercase, in the imperative, at most 72 characters, with no trailing period. The scope is a block name, `scripts`, `styles`, `tools` or `git`. Footers use `Refs #n` or `Fix #n`. See `.github/.gitmessage`.

## Site
- NRG's electricity plan comparison site, authored in DA (da.live, org `AdobeDrago`, site `nrg`). The README's "everything-energy" URLs are older names. Working ZIPs for testing (e.g. `/en/plans?zip=75201`) are listed in `docs/index.md`.
- Locales: root, `/en`, `/es` (`scripts/locale.js`). Links, data paths and entries resolve per locale; root pages use English entries.

## Architecture
- **Page load** (`scripts/scripts.js`): `decorateMain` (icons, `/icons/` image links, auto blocks, sections plus Section Metadata authoring, blocks, buttons), then the placeholders sheet (`loadUiText`), then the page template, then the first section. Header, footer, the remaining sections and JSON-LD load lazily, and `delayed.js` loads after 3 seconds.
- **Templates** (`templates/{name}/`): chosen by the page's `template` metadata and decorate the whole `main` after blocks are decorated. To add one, add it to `TEMPLATES` in `scripts.js` (and to `SECONDARY_NAV_TEMPLATES` if it needs the auto-inserted `secondary-nav` block). Templates insert shared blocks from `/<lang>/fragments/<name>` through `loadFragment`.
- **Interface text** (`scripts/ui-text.js`): components ship `{ en, es }` default strings through `uiText('component', table)`. Authors override them in the locale's placeholders sheet with hyphenated keys (`zip-form-view-plans` → `viewPlans`). Put new user-visible strings there, not inline.
- **Structured Content** (`scripts/structured-content.js`): DA entries are read as JSON from `da-sc.adobeaem.workers.dev` (preview on `.aem.page`/localhost, live elsewhere). `loadEntry(path, schemaName)` returns `null` on a missing entry or a schema mismatch. Entry images are relative and go through `entryMediaUrl`.
  - Providers (`scripts/providers.js`, schema `provider`): `/<lang>/provider-entries/<slug>`. The slug matches the provider page `/<lang>/providers/<slug>` (`pageProviderPath`). The published list comes from `/provider-index.json`.
  - FAQ entries: `scripts/faq-entries.js`, `/<lang>/faq-entries/`.
- **Plans data**: `plan-cards` reads `<locale>/data/plans.json` (sheets `zips` and `plans`) when `?zip=` is present and matches plans to providers by brand code, then by name (`sameProvider`).
- **Indexes**: `helix-query.yaml` is still used and defines `query-index`, `search-index` (FAQ hero search through `ffetch`) and `provider-index`. Entry and fragment folders are excluded from page indexes.
- **Styles**: a layered token system (`styles/brand.css` → `themes.css` dark theme → `sections.css` → block CSS). Use `--color-*` semantic roles in blocks, not `--palette-*`. See `docs/style-system.md`.
- Some blocks have an authoring `README.md` (plan-cards, plan-explorer, provider-hero, zip-hero) describing the expected DA table. Keep it in step when you change a block's content model.
- `deps/lit` is vendored and lint-ignored, like `scripts/aem.js`.
