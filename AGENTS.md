# AGENTS.md - Kemono Download Button Project Guidelines

## Project Architecture & Design Principles

### 1. DRY (Don't Repeat Yourself) & KISS (Keep It Simple, Stupid)
- Keep modules small, focused, and single-purpose.
- Avoid code duplication in DOM building, API calls, URL generation, and error handling.
- Reuse utility functions (`el()`, `gmXmlhttpRequestWithRetries()`, `getApiUrl()`, `getThumbnailUrl()`, `sanitizeFilename()`).

### 2. Modular TypeScript Layout (`src/`)
- All source code must be maintained as clean TypeScript modules inside `src/`.
- Clear separation of concerns:
  - `src/config/`: Constants, default settings schema, and CSS stylesheets.
  - `src/types/`: Centralized TypeScript interface and type definitions.
  - `src/utils/`: DOM generation helpers, HTTP request wrappers, string/URL helpers.
  - `src/state/`: Storage state management (`GM_getValue`/`GM_setValue`), settings import/export.
  - `src/api/`: Endpoint definitions and REST client functions for Kemono, Coomer, and Pawchive.
  - `src/ui/`: Isolated UI component generators (Settings modal, File picker, Author manager, Bulk panel, Post card buttons, Progress bar manager).
  - `src/services/`: Core logic (ZIP creation, individual downloads, queue processing, link generation, translation).
  - `src/index.ts`: Entry point, SPA/PWA router observer, HTMX event hooks, and UserScript metadata header.

### 3. Progressive Web App (PWA) & HTMX SPA Navigation
- Both Kemono and Pawchive operate as HTMX-boosted PWAs (`hx-boost="true"`, dynamic `#main` element swaps).
- The initialization router MUST handle dynamic PWA transitions:
  - Listen for HTMX events: `htmx:afterSettle`, `htmx:afterSwap`, `htmx:historyRestore`.
  - Intercept History API: `popstate`, `history.pushState`, `history.replaceState`.
  - Floating UI controls (`#kdl-fixed-controls`, `#kdl-progress-container`) MUST be attached directly to `document.body` (outside `#main`), ensuring they are never wiped during HTMX DOM swaps.

### 4. UI Kit & Styling
- New and migrated UI is built from the kit (shadcn/ui look: zinc dark default, `--kdl-*` tokens, `kdl-ui-*` classes). It comes from [pinus-ui-kit](https://github.com/bropines/pinus-ui-kit), a git dependency pinned to a tag, and is imported only through `src/ui/kit.ts`, which sets it up (prefix `kdl`, our icons and strings) before anything is drawn. Read the package README (`node_modules/pinus-ui-kit/README.md`) first. Fix the kit itself in that repository and bump the tag here; never patch `node_modules`. In the lock file its `resolved` must stay `git+https://`, which CI can fetch without an SSH key.
- Floating surfaces (dialogs, sheets, panels, toasts, overlays) mount into the shadow root from `getKitRoot()`/`portal()`, so site CSS cannot reach them. Widgets injected into the site's own layout use kit primitives inside a `.kdl-scope` element.
- Settings rows are the kit's `settingRow`/`optionSetting` (through `row()` in `src/ui/settings/controls.ts` and `moduleSettingRows()`); choices with a picture are `options` with `preview` (tiles). The site's look (theme, accent, surfaces, corners, backdrop, layout) is the shadcn skin module's settings marked `appearance`, drawn on the Appearance tab with a live preview; the palette is built from the kit's `PRESETS`/`kitThemeTokens` in `src/modules/shadcnSite/palette.ts`.
- No hardcoded colours, radii or z-indexes in components: use the kit tokens and `LAYERS`. Icons come from `src/config/icons.ts`.
- Keep IDs and classes stable once shipped: user themes and the restyle layer select on them.
- User-visible text goes through `t('area.key')` (`src/i18n`, English baseline in `src/i18n/en/`), module names and setting labels through convention keys; read `src/i18n/README.md`. Translations live in `locales/<code>.json`, contributed by pull request and checked by `npm run check-locales` (`locales/README.md`).

### 5. Dependencies & Userscript Hosts
- **ZIP**: archives are streamed with `fflate`, which is small and bundled. JSZip is no longer used; do not bring it back.
- **Video player**: the kit's `videoPlayer` (no Plyr, no `@require`), set up in `src/features/kui/player.ts` (GM store under `kui.player.*`, labels `kui.player.*`). Its settings rows are the kit's `playerSettings` with the same store. The site still runs its own Plyr on the originals we hide; leave that alone.
- **Lens**: `src/vendor/lens/` is a copy of the chrome-lens-userscript engine. Read its README before touching it.
- **Hosts**: Tampermonkey, Violentmonkey and AdGuard (desktop and Android). AdGuard has no `GM_download` or menu, drops objects written with `GM_setValue` on reload and ignores `responseType`, so store through `readStored`/`writeStored` (`src/state/gmStorage.ts`), save files through `saveBlob` (`src/utils/saveFile.ts`) and request through `gmXmlhttpRequestWithRetries`.

### 6. Multi-Domain & Pawchive Support
- Supported site targets:
  - `https://kemono.su/*`, `https://*.kemono.su/*`
  - `https://kemono.cr/*`, `https://*.kemono.cr/*`
  - `https://coomer.su/*`, `https://*.coomer.su/*`
  - `https://coomer.party/*`, `https://*.coomer.party/*`
  - `https://pawchive.pw/*`, `https://*.pawchive.pw/*`
  - `https://pawchive.st/*`, `https://*.pawchive.st/*`
- Never hardcode domain names (such as `kemono.cr`) in API queries or asset URLs. Use `getApiUrl()` and `getThumbnailUrl()` helper functions that dynamically adapt based on `window.location.origin` and `window.location.hostname`.

### 7. Versioning & Output Files
- Always bump the patch version (the 3rd digit, e.g. `0.2.1` -> `0.2.2`) in `package.json` and `src/index.ts` header whenever code changes are made.
- Commit the rebuilt `kemono-download-button.user.js` with every source change: users auto-update from `main`, and CI fails when the committed build does not match the sources.
- Record user-facing changes in `CHANGELOG.md` under `## [Unreleased]`. Before tagging a release, move them under `## [X.Y.Z] - YYYY-MM-DD`: the release workflow takes its notes from that section and fails without it.
- The build generates the main output file `kemono-download-button.user.js` in the root directory, the preload userstyle in `extras/`, and the copies for other hosts in `builds/` (jsDelivr, gist, GitHub Releases, Cloudflare Worker kemono-dl on workers.dev: the same script with its own `@updateURL`; Sleazy Fork / Greasy Fork: unminified, fflate and wanakana from jsDelivr, as their rules require). Commit `builds/` with every build. Do not generate `.txt` or version-suffixed `.user.js` files.
- The local pre-push hook installed by `node scripts/publish-gist.mjs --install-hook` mirrors published version tags through Git. Check `.git/hooks/kdl-gist.log` after release. If the hook is missing or failed, run `node scripts/publish-gist.mjs` to sync the latest release. Reinstall the hook after changing the publisher.
