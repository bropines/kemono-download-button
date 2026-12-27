import { SELECTORS } from '../../config/selectors';
import { kuiState } from '../../state/kuiState';
import { state } from '../../state/store';
import { LensSession } from './lensSession';
import { lensModeMenu } from '../../ui/components/lensModeMenu';
import { LENS_DISPLAY_CHANGED, lensSettings, NothingToTranslate, translateImage } from '../../services/lensImages';
import { showMessage } from '../../ui/toast';
import { button, ensureKit, kitIcon, tooltip } from '../../ui/kit';
import { lensSearchButtons } from '../../ui/components/kui/lensSearchButtons';
import { fetchPostFileData } from './api';
import { lightboxModule } from './lightbox';
import { GalleryLayoutElement } from '../../types';
import { sanitizeDuplicates } from '../../utils/domChecker';
import { debugModule } from '../../utils/logger';
import { resolveMediaUrl } from '../../utils/helpers';
import { t } from '../../i18n';
import { revealGalleryThumbnail } from './galleryScroll';

// Per container: a slow fetch for the previous post must not block the gallery of the next one
let initializingContainer: Element | null = null;
// One gallery is shown at a time: building the next one drops the last one's display listener,
// which an HTMX swap would otherwise leave behind until the next settings change
let detachDisplayListener: (() => void) | null = null;

/** The original-file and Lens buttons of one thumbnail, once the post's file paths are known */
function addThumbActions(thumbLink: HTMLAnchorElement, wrapper: HTMLElement, relativePath: string | undefined, fileName: string): void {
  if (!relativePath || wrapper.querySelector('.kui-thumb-actions')) return;
  // The file host, not the main domain: pawchive serves /data/ only from file.<domain>
  const fullOriginalPath = resolveMediaUrl(relativePath, fileName);
  thumbLink.dataset.originalPath = fullOriginalPath;
  const actionsContainer = document.createElement("div");
  actionsContainer.className = "kui-thumb-actions";
  const downloadText = t('kui.media.downloadOriginal');
  const download = tooltip(
    button({ href: fullOriginalPath, target: '_blank', icon: 'download', variant: 'secondary', size: 'icon', ariaLabel: downloadText, className: 'kui-action-btn' }),
    { text: downloadText, side: 'left' }
  );
  const lens = lensSearchButtons({ url: () => fullOriginalPath, side: 'left' });
  [download, lens.search, lens.ask].forEach((action) => {
    // The thumbnail under the buttons opens the viewer
    action.addEventListener("click", (e) => e.stopPropagation());
    actionsContainer.appendChild(action);
  });
  wrapper.appendChild(actionsContainer);
}

/**
 * One link per image of the Files block. A file the archive keeps only as a preview (`preview_only` in the API)
 * is rendered by the site as a bare `figure > img`, without the `a.fileThumb` around it; the thumbnail is all
 * there is (the original answers 403), so a detached link to it stands in for the site's own.
 */
function collectImageLinks(container: Element): HTMLAnchorElement[] {
  const links: HTMLAnchorElement[] = [];
  container.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    const siteLink = img.closest<HTMLAnchorElement>('a.fileThumb');
    if (siteLink) {
      if (!links.includes(siteLink)) links.push(siteLink);
      return;
    }
    if (!img.closest('.post__thumbnail') || img.closest('a')) return;
    const src = img.getAttribute('src') || img.dataset.src;
    if (!src) return;
    const standIn = document.createElement('a');
    standIn.href = src;
    standIn.appendChild(img.cloneNode(true));
    links.push(standIn);
  });
  return links;
}

export async function initializeImageGallery(): Promise<void> {
  const originalFilesContainer = document.querySelector(SELECTORS.postFilesContainer);
  if (!originalFilesContainer || originalFilesContainer.classList.contains("kui-gallery-processed"))
    return;

  if (initializingContainer === originalFilesContainer) {
    debugModule.update({ warn: "[Image Gallery] Initialization already in progress. Skipping concurrent execution." });
    return;
  }

  initializingContainer = originalFilesContainer;
  originalFilesContainer.classList.add("kui-gallery-processed");

  try {
    const imageLinks = collectImageLinks(originalFilesContainer);
    if (imageLinks.length === 0) return;

    // The API only adds the per-image actions (original file, Lens): the gallery is built right away, from the
    // page, and they join when the answer is in. Waiting for it first showed the site's own layout, then an
    // empty block, then the gallery
    const fileDataPromise = fetchPostFileData();
    const pendingActions: { thumbLink: HTMLAnchorElement; wrapper: HTMLElement; fileName: string }[] = [];

    const targetSection = originalFilesContainer.closest(".kui-post-section") || originalFilesContainer.parentNode;
    if (!targetSection) return;

    targetSection.querySelectorAll(".kui-gallery-layout").forEach((el) => el.remove());
    detachDisplayListener?.();
    detachDisplayListener = null;

    ensureKit();
    const galleryLayout = document.createElement("div") as GalleryLayoutElement;
    galleryLayout.className = "kui-gallery-layout kdl-scope";
    const thumbList = document.createElement("div");
    thumbList.className = "kui-gallery-thumbnails";
    const previewContainer = document.createElement("div");
    previewContainer.className = "kui-gallery-preview";
    const previewImage = document.createElement("img");
    previewImage.className = "kui-gallery-preview-image";
    const thumbToggle = tooltip(button({
      icon: 'panel-left-close',
      variant: 'secondary',
      size: 'icon',
      ariaLabel: t('kui.gallery.toggleThumbnails'),
      className: 'kui-gallery-thumb-toggle',
      onClick: () => {
        thumbList.classList.add("kui-anim");
        const collapsed = thumbList.classList.toggle("kui-collapsed");
        thumbToggle.replaceChildren(kitIcon(collapsed ? 'panel-left-open' : 'panel-left-close'));
        thumbToggle.setAttribute('aria-expanded', String(!collapsed));
      },
    }), { text: t('kui.gallery.toggleThumbnails'), side: 'left' });
    thumbToggle.setAttribute('aria-expanded', 'true');
    previewContainer.appendChild(previewImage);
    previewContainer.appendChild(thumbToggle);

    const session = new LensSession(imageLinks, () => galleryLayout.isConnected);
    const menu = state.settings.showImageTranslateButton ? lensModeMenu(session, false) : null;
    const overrides = new Map<number, boolean>();
    const enabled = (index: number) => !!menu && (overrides.get(index) ?? session.includes(index, false));
    let revision = 0;
    let deferredPreview = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let translateBtn: HTMLButtonElement | null = null;
    if (state.settings.showImageTranslateButton) {
      translateBtn = tooltip(button({
        icon: 'languages',
        variant: 'secondary',
        size: 'icon',
        ariaLabel: t('kui.lens.translateImage'),
        className: 'kui-action-btn',
      }), { text: t('kui.lens.translateToggle'), side: 'right' });
      const previewActions = document.createElement("div");
      previewActions.className = "kui-gallery-preview-actions";
      previewActions.append(translateBtn, menu!.trigger);
      previewContainer.appendChild(previewActions);
    }
    galleryLayout.appendChild(thumbList);
    galleryLayout.appendChild(previewContainer);

    targetSection.appendChild(galleryLayout);
    (originalFilesContainer as HTMLElement).style.display = "none";

    let currentIndex = 0;
    let thumbLinks: HTMLAnchorElement[] = [];

    const setActive = (index: number, reveal = false) => {
      currentIndex = (index + imageLinks.length) % imageLinks.length;
      const activeThumbLink = thumbLinks[currentIndex];
      const originalPageLink = imageLinks[currentIndex];
      if (!activeThumbLink || !originalPageLink) return;
      const imgEl = originalPageLink.querySelector<HTMLImageElement>("img");
      if (!imgEl) return;
      clearTimeout(timer);
      revision++;
      if (previewImage.src !== imgEl.src) previewImage.src = imgEl.src;
      const active = enabled(currentIndex);
      setButton(active, false);
      deferredPreview = active && lightboxModule.isActive;
      if (active && !deferredPreview) timer = setTimeout(() => {
        if (lightboxModule.isActive) deferredPreview = true;
        else void translateCurrent(false);
      }, 160);
      thumbLinks.forEach((link) => link.classList.remove("kui-thumb-active"));
      activeThumbLink.classList.add("kui-thumb-active");
      if (reveal) revealGalleryThumbnail(thumbList, activeThumbLink);
    };

    galleryLayout.navigate = (direction: number) => setActive(currentIndex + direction, true);

    const setButton = (active: boolean, busy: boolean) => {
      if (!translateBtn) return;
      translateBtn.dataset.state = active ? 'on' : 'off';
      translateBtn.setAttribute('aria-pressed', String(active));
      translateBtn.setAttribute('aria-busy', String(busy));
      translateBtn.replaceChildren(kitIcon(busy ? 'loader-circle' : 'languages', busy ? 'kdl-ui-spin' : undefined));
    };

    const translateCurrent = async (manual: boolean) => {
      const token = ++revision;
      const link = imageLinks[currentIndex];
      if (!galleryLayout.isConnected || !link) return;
      setButton(true, true);
      try {
        const translated = await translateImage(link.dataset.originalPath || link.href);
        if (revision === token && galleryLayout.isConnected) previewImage.src = translated;
      } catch (error) {
        if (revision !== token || !galleryLayout.isConnected) return;
        overrides.set(currentIndex, false);
        if (manual || !(error instanceof NothingToTranslate)) {
          showMessage(t('kui.lens.error', { message: (error as Error).message }), 'error');
        }
      } finally {
        if (revision === token) setButton(enabled(currentIndex), false);
      }
    };

    translateBtn?.addEventListener('click', e => {
      e.stopPropagation();
      clearTimeout(timer);
      const next = !enabled(currentIndex);
      overrides.set(currentIndex, next);
      if (next) void translateCurrent(true);
      else setActive(currentIndex);
    });

    if (menu) {
      const unsubscribe = session.subscribe(changed => {
        if (!changed) return;
        overrides.clear();
        setActive(currentIndex);
      });
      let language = lensSettings().targetLang;
      const onDisplayChanged = () => {
        if (!galleryLayout.isConnected) return;
        const previous = language;
        language = lensSettings().targetLang;
        if (session.total && previous !== language) session.select(session.mode);
        else setActive(currentIndex);
      };
      document.addEventListener(LENS_DISPLAY_CHANGED, onDisplayChanged);
      detachDisplayListener = () => {
        clearTimeout(timer);
        revision++;
        unsubscribe();
        menu.dispose();
        document.removeEventListener(LENS_DISPLAY_CHANGED, onDisplayChanged);
      };
    }

    let touchStartX = 0;
    previewImage.addEventListener("touchstart", (e) => {
      touchStartX = e.changedTouches[0].clientX;
    });
    previewImage.addEventListener("touchend", (e) => {
      const deltaX = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(deltaX) > 40 && galleryLayout.navigate)
        galleryLayout.navigate(deltaX < 0 ? 1 : -1);
    });

    thumbLinks = imageLinks.map((thumbLink, index) => {
      const wrapper = document.createElement("div");
      wrapper.className = "kui-thumb-wrapper";
      const imgChild = thumbLink.querySelector("img");
      const newThumb = imgChild ? imgChild.cloneNode(true) : document.createElement("img");
      const newThumbLink = document.createElement("a");
      newThumbLink.href = "#";
      newThumbLink.addEventListener("click", (e) => {
        e.preventDefault();
        setActive(index, true);
      });
      newThumbLink.appendChild(newThumb);
      wrapper.appendChild(newThumbLink);
      const fileName = thumbLink.getAttribute("download");
      if (fileName) pendingActions.push({ thumbLink, wrapper, fileName });
      thumbList.appendChild(wrapper);
      return newThumbLink;
    });

    void fileDataPromise.then((fileDataMap) => {
      if (!galleryLayout.isConnected) return;
      pendingActions.forEach(({ thumbLink, wrapper, fileName }) => addThumbActions(thumbLink, wrapper, fileDataMap.get(fileName), fileName));
    });

    if (kuiState.isPreloadEnabled) {
      imageLinks.forEach((link, i) => {
        const urlToPreload = link.dataset.originalPath || link.href;
        if (i > 0) {
          const img = new Image();
          img.src = urlToPreload;
        }
      });
    }

    previewImage.addEventListener("click", () => {
      // A translated preview opens translated
      lightboxModule.open(imageLinks, currentIndex, enabled(currentIndex), session, () => {
        if (deferredPreview && galleryLayout.isConnected) setActive(currentIndex);
      });
    });

    setActive(0);
    sanitizeDuplicates();
  } finally {
    if (initializingContainer === originalFilesContainer) initializingContainer = null;
  }
}
