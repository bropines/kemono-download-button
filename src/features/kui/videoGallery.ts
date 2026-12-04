// The post's videos in one player: the site's own players are hidden and their videos go into the kit's
// videoPlayer (controls, playlist, keys, gestures, loop, remembered settings; see ./player.ts).
import { SELECTORS } from '../../config/selectors';
import { VideoData } from '../../types';
import { ensureKit, videoPlayer, type VideoPlayerHandle } from '../../ui/kit';
import { t } from '../../i18n';
import { state } from '../../state/store';
import { migratePlayerSettings, PLAYER_PREFIX, playerLabels, playerStore } from './player';

// The site builds its own Plyr on every <video> with a one-shot loadedmetadata listener (it sizes the player) and,
// when leaving the page, destroys the player and reloads the video. If the video never loaded (our hidden originals
// are preload=none), that listener fires after the player is gone and throws on the next pages
// ("Cannot read properties of null (reading 'container')"). Letting it fire once while the player is still alive
// is harmless (the video has no size yet) and consumes it. Done before the site's own teardown.
export function flushHiddenOriginalListeners(): void {
  document.querySelectorAll<HTMLVideoElement>('.kui-hidden-original video, video.kui-hidden-original').forEach((video) => {
    try {
      video.dispatchEvent(new Event('loadedmetadata'));
    } catch (e) {}
  });
}
let flushHooked = false;
function hookFlush(): void {
  if (flushHooked) return;
  flushHooked = true;
  // Capture on document runs before the site's own (bubbling) htmx handlers that stop and destroy its players
  ['htmx:beforeSwap', 'htmx:beforeHistorySave'].forEach((type) => document.addEventListener(type, flushHiddenOriginalListeners, true));
}

let activePlayer: VideoPlayerHandle | null = null;
let fluidGuard: MutationObserver | null = null;

export function destroyVideoGallery(): void {
  flushHiddenOriginalListeners();
  fluidGuard?.disconnect();
  fluidGuard = null;
  activePlayer?.destroy();
  activePlayer = null;
}

export function initializeVideoGallery(): void {
  const postBody = document.querySelector(SELECTORS.postBody);
  // Off in Settings: the site's own player stays
  if (!postBody || !state.settings.replaceVideoPlayer) return;

  if (postBody.classList.contains("kui-video-gallery-processed") || postBody.querySelector(".kui-video-gallery-layout"))
    return;

  const videosData: VideoData[] = [];
  let videoSectionContainer: HTMLElement | null = null;
  const elementsToHide: HTMLElement[] = [];

  const hideElement = (el: HTMLElement | null) => {
    if (!el || elementsToHide.includes(el)) return;
    elementsToHide.push(el);
  };

  const postVideosList = postBody.querySelector("ul.post__videos, .kui-video-section ul, ul[style*='post__videos']");

  if (postVideosList) {
    videoSectionContainer = (postVideosList.closest(".kui-video-section") || postVideosList.parentElement) as HTMLElement;
    hideElement(postVideosList as HTMLElement);
    // Direct children only: Fluid Player injects its own <ul><li> context menu inside each item
    const items = Array.from(postVideosList.querySelectorAll<HTMLElement>(":scope > li"));
    items.forEach((item, index) => {
      hideElement(item);
      const summary = item.querySelector("summary")?.textContent?.trim();
      const sourceEl = item.querySelector<HTMLSourceElement>("video source") || item.querySelector<HTMLVideoElement>("video");
      const linkEl = item.querySelector<HTMLAnchorElement>("a[href]");
      const src = sourceEl?.src || linkEl?.href || "";

      if (src) {
        videosData.push({
          title: summary || src.split("/").pop()?.split("?")[0] || t('kui.video.untitled', { n: index + 1 }),
          src: src
        });
      }
    });
  }

  const rawVideos = Array.from(postBody.querySelectorAll<HTMLVideoElement>("video"));
  rawVideos.forEach((video, index) => {
    if (video.closest(".kui-video-gallery-layout"))
      return;

    const parentContainer = (video.closest("li, .post__file, .fileThumb, figure, div.post__video, .fluid_video_wrapper") as HTMLElement) || video;
    hideElement(parentContainer);
    hideElement(video);

    const src = video.src || video.querySelector("source")?.src || "";
    if (src && !videosData.some(v => v.src === src)) {
      const titleCandidate = parentContainer.querySelector("summary, figcaption, .file-name, a")?.textContent?.trim()
        || video.getAttribute("title")
        || src.split("/").pop()?.split("?")[0]
        || t('kui.video.untitled', { n: index + 1 });

      videosData.push({
        title: titleCandidate,
        src: src
      });
      if (!videoSectionContainer) {
        videoSectionContainer = parentContainer.parentElement;
      }
    }
  });

  postBody.querySelectorAll<HTMLElement>(".fluid_video_wrapper").forEach((wrapper) => {
    if (!wrapper.closest(".kui-video-gallery-layout")) {
      hideElement(wrapper);
    }
  });

  if (videosData.length === 0) return;

  const targetParent = videoSectionContainer || document.querySelector(SELECTORS.postFilesContainer) || postBody;
  targetParent.classList.add("kui-video-gallery-processed");

  elementsToHide.forEach((el) => {
    el.classList.add("kui-hidden-original");
    el.style.setProperty("display", "none", "important");
  });

  hookFlush();

  // A layout removed without cleanup (e.g. by sanitizeDuplicates) leaves its player alive
  destroyVideoGallery();
  migratePlayerSettings();
  ensureKit();

  const player = videoPlayer({
    playlist: videosData.map((v) => ({ src: v.src, title: v.title, type: 'video/mp4' })),
    store: playerStore,
    storePrefix: PLAYER_PREFIX,
    labels: playerLabels,
    // Keys work without clicking the player first, as with Plyr. Outside the player the arrows stay the page's
    // (scrolling, the image gallery, the site's next post); in the player they seek.
    keyboard: 'global',
    gestures: { formatSeek: (n) => t('kui.video.seekSeconds', { n }) },
  });
  activePlayer = player;

  const galleryLayout = document.createElement("div");
  galleryLayout.className = "kui-video-gallery-layout kui-post-section kdl-scope";
  galleryLayout.appendChild(player.element);

  if (postVideosList && postVideosList.parentElement) {
    postVideosList.parentElement.appendChild(galleryLayout);
  } else {
    targetParent.appendChild(galleryLayout);
  }

  // The site runs fluidPlayer() on every <video> in the document (pawchive: getElementsByTagName("video")),
  // possibly after we built the gallery, and wraps our <video> in its own player. Put the video back first in the
  // player box, drop Fluid's wrapper and controls, and load the video again.
  let fluidEvictions = 0;
  fluidGuard = new MutationObserver(() => {
    const wrapper = galleryLayout.querySelector(".fluid_video_wrapper");
    if (fluidEvictions >= 3 || !wrapper) return;
    fluidEvictions++;
    player.video.removeAttribute("controls");
    player.box.prepend(player.video);
    wrapper.remove();
    player.select(player.index());
  });
  fluidGuard.observe(galleryLayout, { childList: true, subtree: true });
}
