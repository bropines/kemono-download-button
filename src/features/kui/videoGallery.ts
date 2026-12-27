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
// A site-wide Plyr or Fluid scan must never claim our media element. Keep the kit's
// controls in the page for keyboard focus and fullscreen, isolating just the video.
function isolateMedia(video: HTMLVideoElement): void {
  const host = document.createElement('div');
  host.className = video.className;
  video.replaceWith(host);
  Object.assign(video.style, { display: 'block', width: '100%', height: '100%', objectFit: 'contain' });
  host.attachShadow({ mode: 'open' }).append(video);
}

function mediaSource(video: HTMLVideoElement | null, fallback = '') {
  const source = video?.querySelector<HTMLSourceElement>('source[src]');
  const src = video?.src || source?.src || video?.currentSrc || fallback;
  const poster = video?.poster || video?.dataset.poster || undefined;
  const type = source?.src === src ? source.type || undefined : undefined;
  return { src, poster, type };
}

export function destroyVideoGallery(): void {
  flushHiddenOriginalListeners();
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
      const media = mediaSource(item.querySelector('video'), item.querySelector<HTMLAnchorElement>('a[href]')?.href);
      const { src } = media;
      if (src) {
        videosData.push({
          title: summary || src.split("/").pop()?.split("?")[0] || t('kui.video.untitled', { n: index + 1 }),
          ...media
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

    const media = mediaSource(video);
    const { src } = media;
    if (src && !videosData.some(v => v.src === src)) {
      const titleCandidate = parentContainer.querySelector("summary, figcaption, .file-name, a")?.textContent?.trim()
        || video.getAttribute("title")
        || src.split("/").pop()?.split("?")[0]
        || t('kui.video.untitled', { n: index + 1 });

      videosData.push({
        title: titleCandidate,
        ...media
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
    playlist: videosData,
    store: playerStore,
    storePrefix: PLAYER_PREFIX,
    labels: playerLabels,
    // Keys work without clicking the player first, as with Plyr. Outside the player the arrows stay the page's
    // (scrolling, the image gallery, the site's next post); in the player they seek.
    keyboard: 'global',
    gestures: { formatSeek: (n) => t('kui.video.seekSeconds', { n }) },
  });
  isolateMedia(player.video);
  activePlayer = player;

  const galleryLayout = document.createElement("div");
  galleryLayout.className = "kui-video-gallery-layout kui-post-section kdl-scope";
  galleryLayout.appendChild(player.element);

  if (postVideosList && postVideosList.parentElement) {
    postVideosList.parentElement.appendChild(galleryLayout);
  } else {
    targetParent.appendChild(galleryLayout);
  }
}
