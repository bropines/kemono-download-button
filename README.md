# Kemono & Pawchive Download Button

[![Version](https://img.shields.io/github/package-json/v/bropines/kemono-download-button?label=version)](https://raw.githubusercontent.com/bropines/kemono-download-button/main/kemono-download-button.user.js)
[![CI](https://github.com/bropines/kemono-download-button/actions/workflows/ci.yml/badge.svg)](https://github.com/bropines/kemono-download-button/actions/workflows/ci.yml)
![License](https://img.shields.io/badge/license-MIT-green.svg)

A userscript for **Kemono**, **Coomer** and **Pawchive**: download posts, files and whole creators in one click, read posts in a cleaner interface, and translate titles, text, comments and even the text inside images.

## Install

**[Install / update the userscript](https://raw.githubusercontent.com/bropines/kemono-download-button/main/kemono-download-button.user.js)**

The link is permanent: your userscript manager checks it for updates on its own. What changed in each version is in [CHANGELOG.md](CHANGELOG.md).

**Settings → General → About** lets you check for a release manually or turn automatic checks off. By default, the script waits for the page to load and checks a small JSON file on GitHub Releases or jsDelivr every six hours while a site tab is visible. Open **What’s new** to review the notes, update from your mirror, snooze for six hours or skip that version. Skipping silences the script’s reminder only. Your userscript manager controls installation and its own automatic updates.

The same script from other hosts, if GitHub's raw files do not open for you. Each copy updates from the host you installed it from:

| Host | Install |
| :--- | :--- |
| jsDelivr (CDN) | [kemono-download-button.jsdelivr.user.js](https://cdn.jsdelivr.net/gh/bropines/kemono-download-button/builds/kemono-download-button.jsdelivr.user.js) |
| GitHub Gist | [kemono-download-button.user.js](https://gist.githubusercontent.com/bropines/d95924125e05f376d5bab737e1ed7463/raw/kemono-download-button.user.js) |
| Cloudflare (workers.dev mirror) | [kemono-download-button.user.js](https://kemono-dl.bropines.workers.dev/kemono-download-button.user.js) |
| GitHub Releases (latest release only) | [kemono-download-button.release.user.js](https://github.com/bropines/kemono-download-button/releases/latest/download/kemono-download-button.release.user.js) |
| Sleazy Fork | [script page](https://sleazyfork.org/scripts/607929-kemono-pawchive-download-button) (updates through Sleazy Fork) |

| Manager | Status |
| :--- | :--- |
| Tampermonkey | Reference host |
| Violentmonkey | Supported |
| AdGuard (desktop and Android) | Supported. It has no userscript menu, so open settings with the **Downloader Settings** and **UI Settings** buttons in the site's header or sidebar |

Greasemonkey 4 is not supported: it only offers the `GM.*` API.

**Optional: no flash on page load.** Userscript managers start scripts once the page is already drawn, so the site's own layout shows for a moment. With [Stylus](https://github.com/openstyles/stylus#readme) or AdGuard (its userstyles) installed, **[install this tiny style](https://raw.githubusercontent.com/bropines/kemono-download-button/main/extras/kdl-preload.user.css)**: it shows a loading skeleton instead of the old layout from the first frame until the script is ready (1.5 s at most). The welcome screen shown after install offers the same button.

## Supported sites

| Service | Domains |
| :--- | :--- |
| Kemono | `kemono.su`, `kemono.cr` and their subdomains |
| Coomer | `coomer.su`, `coomer.party` and their subdomains |
| Pawchive | `pawchive.pw`, `pawchive.st` and their subdomains |

## Features

### Downloading
- **Post buttons**: the whole post as a ZIP, images only, attachments only, links copied in aria2/IDM format, links saved as a text file, or shared.
- **Streaming ZIPs** built with `fflate`, so large archives do not freeze the page. Compression level is configurable; the archive can include `metadata.json`, the post text, tags, comments and an HTML index.
- **Pick files** before downloading, and skip extensions you never want.
- **Bulk downloads** from a creator's page: tick posts (or Ctrl+click and Shift+click cards) and get one archive or one per post. The author manager downloads every post a creator has.
- **Reliable fetching**: configurable retries, cancel any task, automatic fallback to the file host, and an IndexedDB cache of files and post metadata.
- **File name templates** with `{author_name}`, `{post_date}`, `{post_title}`, `{post_id}`, `{user_id}`, `{service}`, `{file_index}`, `{global_file_index}`, `{file_name}`, `{original_file_name}`, `{file_ext}`.

### Reading
- **Image gallery** with thumbnails and a lightbox (zoom, pan, swipe, download the original, search with Google Lens).
- **Video player** replacing the site's own: playlist, keys, tap and swipe gestures, loop, speed, remembered volume. Its defaults are in Settings → Images.
- **Link buttons** for Mega, Gofile and other hosts, with passwords recognised even when glued to the link.
- **Comments** as a list, a grid of equal cards or a carousel; author replies threaded under the comment they answer; long comments expand in place.
- Empty sections hidden, viewed posts marked, adjustable card grid, and an optional built-in ad blocker.

### Translation
- **Text**: the post title, its content and every comment get their own translate button. Google (the default), Yandex, Lara and free DeepL work without a key; OpenAI-compatible APIs (OpenAI, Gemini, OpenRouter, local servers), native Gemini and DeepL need one. If one fails, others can be tried in the order you choose (off by default).
- **Text inside images** through Google Lens, rendered in place the way Chrome's Lens overlay does it: manga mode, two ways of erasing the original, line spacing, re-wrapping, and answers remembered across reloads. No key needed.

## Development

Requires Node.js 22 or newer.

```bash
git clone https://github.com/bropines/kemono-download-button.git
cd kemono-download-button
npm ci
npm run typecheck
npm run build
```

`npm run build` bundles `src/` with Vite and writes the single file `kemono-download-button.user.js`, with the metadata header taken from `src/index.ts`.

```
src/
  api/          site REST clients (Kemono/Coomer, Pawchive)
  config/       constants, selectors, icons, default settings
  features/     reading UI: gallery, video, comments, translation buttons, ad blocker
  services/     downloads, ZIP, cache, queue, translators, Lens image translation
  state/        settings and GM storage
  styles/       CSS written as TypeScript modules
  ui/           settings modal, file picker, bulk panel, author manager
  vendor/lens/  copy of the Lens engine; read its README before editing
```

### Releasing

Every push to `main` reaches users through the auto-update link, so the committed script must always be a build of the committed sources. CI checks that, and that the versions agree.

1. Bump the patch version in `package.json` and the `@version` line in `src/index.ts`.
2. Note user-facing changes in `CHANGELOG.md` under `## [Unreleased]`.
3. `npm run build` and commit the rebuilt `kemono-download-button.user.js` and `builds/` together with the sources. `builds/` holds the copies for other hosts (jsDelivr, the gist, GitHub Releases, and the unminified Sleazy Fork / Greasy Fork build, whose libraries come from jsDelivr to stay under the 2 MB limit).
4. Push to `main`. For a GitHub Release, rename `[Unreleased]` to the version and date, commit, then push a tag: `git tag v0.8.50 && git push origin v0.8.50`. The release notes are that section of `CHANGELOG.md`, and the release fails if it is missing. The release attaches every build and purges the jsDelivr cache.
5. Run `node scripts/publish-gist.mjs --install-hook` once per release checkout and again after publisher changes. The local pre-push hook starts a background task for version tags. It waits up to 15 minutes for the public GitHub release, verifies the Gist build's version and SHA-256, then pushes it through Git using the local credential manager. Keep the machine online until it finishes. Check `.git/hooks/kdl-gist.log` for the result. For releases made elsewhere or a missed update, run `node scripts/publish-gist.mjs` to sync the latest published release. Repeated runs leave an up-to-date Gist untouched.
6. Sleazy Fork (script 607929) syncs `builds/kemono-download-button.sleazyfork.user.js` and the README on its own, about once a day; a GitHub webhook set up from its admin page makes it immediate.

## Credits

- Original script by hoami_523.
- Image translation: the engine of [chrome-lens-userscript](https://github.com/bropines/chrome-lens-userscript) (MIT).
- Interface kit: [pinus-ui-kit](https://github.com/bropines/pinus-ui-kit) (MIT).
- [fflate](https://github.com/101arrowz/fflate) (MIT), [Lucide](https://lucide.dev) icons (ISC).

## License

MIT License. Free for personal and non-commercial use.
