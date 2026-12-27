import { LensSession } from './lensSession';
import { lensModeMenu } from '../../ui/components/lensModeMenu';
import { wheelPager } from './wheelPager';
// The image viewer: the kit's lightbox (showing, zoom and gestures, paging, keys, focus, page scroll) with this
// script's toolbar buttons and its Lens translation, shown through setDisplay() and set up in the layer slot.
import { KUI_STORAGE_KEYS } from '../../config/storage';
import { readStored, writeStored } from '../../state/gmStorage';
import { state } from '../../state/store';
import { LENS_DISPLAY_CHANGED, LENS_DISPLAY_PREVIEW, NothingToTranslate, renderTranslation } from '../../services/lensImages';
import { createLensPanel } from '../../ui/components/kui/lensPanel';
import { lensSearchButtons, type LensSearchButtons } from '../../ui/components/kui/lensSearchButtons';
import { addKitStyles, button, kitIcon, lightbox, setActionState, toast, tooltip, type LightboxHandle } from '../../ui/kit';
import { lensPanelStyles } from '../../styles/components/lensPanel.styles';
import { t } from '../../i18n';

type RenderKind = 'draft' | 'final';
type IconButtonName = Parameters<typeof kitIcon>[0];
type Box = LightboxHandle<HTMLAnchorElement>;

const PANEL_OPEN = 'kui-lens-panel-open';

// The lightbox lives in the kit's shadow root, above every page layer, where the page's toasts can't reach:
// its messages go through the kit's toaster instead
function notify(message: string, type: 'info' | 'error' = 'info'): void {
  toast({ title: message, variant: type === 'error' ? 'destructive' : 'default' });
}

const iconButton = (id: string, iconName: IconButtonName, text: string, onClick: () => void) =>
  tooltip(button({ id, icon: iconName, variant: 'secondary', size: 'icon', ariaLabel: text, className: 'kui-action-btn', onClick }), { text, side: 'bottom' });

export const lightboxModule = {
  box: null as Box | null,
  // Translation is a mode, not a property of one picture: it stays on while paging through a post
  translateMode: false,
  // The translation is on screen (the mode is on and its render has arrived)
  isTranslated: false,
  // The translated picture, at a multiple of the original's size, drawn over the same coordinates
  translation: null as HTMLCanvasElement | null,
  // Where the original actually loaded from: the site's own link when the API-derived one failed
  originalSrc: '',
  // Renders finish out of order; one started for an earlier picture or mode must not reach the screen
  renderToken: 0,
  rendering: false,
  wantedRender: null as RenderKind | null,
  // Set by the button, cleared by paging: a page without text is only worth a message when asked about
  askedHere: false,
  // The controls the render loop and paging touch; rebuilt on every open
  downloadBtn: null as HTMLAnchorElement | null,
  lensSearch: null as LensSearchButtons | null,
  copyBtn: null as HTMLButtonElement | null,
  translateBtn: null as HTMLButtonElement | null,
  panelBtn: null as HTMLButtonElement | null,
  panel: null as HTMLElement | null,
  boundDisplayPreview: null as (() => void) | null,
  boundDisplayChanged: null as (() => void) | null,

  get isActive(): boolean {
    return !!this.box?.isOpen();
  },
  init() {
    this.box?.close();
    this.box = null;
  },
  // `translated`: the picture was already translated where it was opened from, so it opens translated
  open(links: HTMLAnchorElement[], index: number, translated = false, shared?: LensSession, onReturn?: () => void) {
    if (this.isActive || !links.length) return;
    const wheel = new AbortController();
    const session = shared ?? new LensSession(links, () => !wheel.signal.aborted && links[0].isConnected);
    let current = index;
    const applyMode = () => {
      this.translateMode = state.settings.showImageTranslateButton && session.includes(current, true);
    };
    if (session.mode === 'off') this.translateMode = translated && state.settings.showImageTranslateButton;
    else applyMode();
    addKitStyles('kui-lightbox', lensPanelStyles);
    const menu = state.settings.showImageTranslateButton ? lensModeMenu(session, true) : null;
    const unsubscribe = session.subscribe(changed => {
      if (!changed) return;
      this.renderToken++;
      this.wantedRender = null;
      this.isTranslated = false;
      this.translation = null;
      this.showDisplay();
      applyMode();
      this.setTranslateButton(false);
      this.requestRender('final');
    });
    this.box = lightbox<HTMLAnchorElement>({
      // thumb: the post's own preview, already loaded, shows at once while the original comes in
      items: links.map((link) => ({ src: link.dataset.originalPath || link.href, fallback: link.href, thumb: link.querySelector('img')?.currentSrc || undefined, data: link })),
      index,
      animate: !state.settings.viewerDisableAnimations,
      label: t('kui.lightbox.label'),
      hints: { previous: t('kui.lightbox.previousHint'), next: t('kui.lightbox.nextHint') },
      labels: { retry: () => t('kui.lightbox.retry') },
      actions: () => this.buildActions(menu?.trigger),
      layer: () => this.buildPanel(),
      onChange: (i, item) => {
        current = i;
        if (session.mode !== 'off') applyMode();
        this.onPicture(item.src);
      },
      onLoad: (image) => {
        this.originalSrc = image.src;
        // After the original, so the translation is made from the address that actually loaded
        this.requestRender('final');
      },
      onOpen: (box) => {
        if (state.settings.viewerWheelPaging && links.length > 1) {
          const page = wheelPager(() => box.prev(), () => box.next());
          box.view()?.element.addEventListener('wheel', page, { capture: true, passive: false, signal: wheel.signal });
        }
        if (this.panel) this.setPanelOpen(readStored(KUI_STORAGE_KEYS.LENS_PANEL_OPEN, false));
        this.addListeners();
      },
      onClose: () => {
        wheel.abort();
        this.renderToken++;
        unsubscribe();
        menu?.dispose();
        this.removeListeners();
        this.lensSearch?.closeAsk();
        if (onReturn) queueMicrotask(onReturn);
        this.wantedRender = null;
        this.translation = null;
      },
    });
    this.box.open(index);
  },
  close() {
    this.box?.close();
  },
  buildActions(modeButton?: HTMLButtonElement): Array<HTMLElement | null> {
    const translating = state.settings.showImageTranslateButton;
    this.downloadBtn = tooltip(
      button({ id: 'kui-lightbox-download-btn', href: '#', target: '_blank', icon: 'download', variant: 'secondary', size: 'icon', download: true, ariaLabel: t('kui.media.downloadOriginal'), className: 'kui-action-btn' }),
      { text: t('kui.media.downloadOriginal'), side: 'bottom' }
    );
    // The picture as it actually loaded; before that, the address it is being loaded from
    this.lensSearch = lensSearchButtons({
      url: () => this.originalSrc || this.currentOriginalPath(),
      side: 'bottom',
      ids: { search: 'kui-lightbox-lens-btn', ask: 'kui-lightbox-ask-btn' },
    });
    this.copyBtn = iconButton('kui-lightbox-copy-btn', 'link', t('kui.lightbox.copyLink'), () => this.handleCopyLink());
    this.translateBtn = translating ? iconButton('kui-lightbox-translate-btn', 'languages', t('kui.lens.translateToggle'), () => this.handleTranslate()) : null;
    this.panelBtn = translating ? iconButton('kui-lightbox-lens-settings-btn', 'sliders-horizontal', t('kui.lightbox.displaySettings'), () => this.setPanelOpen(!!this.panel?.hidden)) : null;
    return [this.downloadBtn, this.copyBtn, this.lensSearch.search, this.lensSearch.ask, this.translateBtn, modeButton ?? null, this.panelBtn];
  },
  buildPanel(): HTMLElement | null {
    this.panel = state.settings.showImageTranslateButton ? createLensPanel(() => this.setPanelOpen(false)) : null;
    return this.panel;
  },
  currentOriginalPath(): string {
    const link = this.box?.item()?.data;
    return link ? link.dataset.originalPath || link.href : '';
  },
  // Another picture: its translation is still to come, and a render running for the last one is stale
  onPicture(src: string) {
    if (this.downloadBtn) this.downloadBtn.href = src;
    // A question typed for the last picture is not one about this picture
    this.lensSearch?.closeAsk();
    this.isTranslated = false;
    this.translation = null;
    this.originalSrc = '';
    this.askedHere = false;
    this.renderToken++;
    this.setTranslateButton(false);
  },
  handleCopyLink() {
    const btn = this.copyBtn;
    if (!btn || btn.disabled) return;
    navigator.clipboard.writeText(this.currentOriginalPath()).then(() => {
      btn.replaceChildren(kitIcon('check'));
      btn.disabled = true;
      setTimeout(() => {
        btn.replaceChildren(kitIcon('link'));
        btn.disabled = false;
      }, 1500);
    });
  },
  addListeners() {
    // A slider moving asks for quick drafts; letting go asks for the full-quality picture.
    // A translation that is off screen is simply dropped: turning it back on renders it afresh.
    this.boundDisplayPreview = () => this.onDisplaySettings('draft');
    this.boundDisplayChanged = () => this.onDisplaySettings('final');
    document.addEventListener(LENS_DISPLAY_PREVIEW, this.boundDisplayPreview);
    document.addEventListener(LENS_DISPLAY_CHANGED, this.boundDisplayChanged);
  },
  removeListeners() {
    if (this.boundDisplayPreview) document.removeEventListener(LENS_DISPLAY_PREVIEW, this.boundDisplayPreview);
    if (this.boundDisplayChanged) document.removeEventListener(LENS_DISPLAY_CHANGED, this.boundDisplayChanged);
    this.boundDisplayPreview = this.boundDisplayChanged = null;
  },
  onDisplaySettings(kind: RenderKind) {
    if (this.translateMode) this.requestRender(kind);
    else this.translation = null;
  },
  setPanelOpen(open: boolean) {
    const { panel } = this;
    if (!panel) return;
    panel.hidden = !open;
    this.box?.element()?.classList.toggle(PANEL_OPEN, open);
    if (this.panelBtn) setActionState(this.panelBtn, open);
    writeStored(KUI_STORAGE_KEYS.LENS_PANEL_OPEN, open);
  },
  setTranslateButton(busy: boolean) {
    const btn = this.translateBtn;
    if (!btn) return;
    // Not setButtonLoading: that disables the button, and translation must stay switchable off mid-render
    btn.replaceChildren(kitIcon(busy ? 'loader-circle' : 'languages', busy ? 'kdl-ui-spin' : undefined));
    btn.setAttribute('aria-busy', String(busy));
    setActionState(btn, this.translateMode);
    btn.setAttribute('aria-label', this.translateMode ? t('kui.lens.showOriginal') : t('kui.lens.translateImage'));
  },
  // The translation over the original when it is on screen, the original otherwise
  showDisplay() {
    this.box?.setDisplay(this.isTranslated && this.translation ? this.translation : null);
  },
  handleTranslate() {
    if (this.translateMode) {
      // Off, including while a render is still running: its result is dropped
      this.translateMode = false;
      this.isTranslated = false;
      this.wantedRender = null;
      this.renderToken++;
      this.setTranslateButton(false);
      this.showDisplay();
      return;
    }
    this.translateMode = true;
    this.askedHere = true;
    if (this.translation) {
      this.isTranslated = true;
      this.setTranslateButton(false);
      this.showDisplay();
      return;
    }
    this.requestRender('final');
  },
  requestRender(kind: RenderKind) {
    if (!this.translateMode || !this.box?.loaded()) return;
    // A final render outranks a waiting draft, and a draft never downgrades a waiting final
    this.wantedRender = kind === 'final' || this.wantedRender === 'final' ? 'final' : 'draft';
    if (!this.rendering) void this.renderLoop();
  },
  // One render at a time, always of the latest settings: requests made while one runs collapse into the next
  async renderLoop() {
    this.rendering = true;
    this.setTranslateButton(true);
    try {
      while (this.wantedRender && this.translateMode && this.isActive) {
        const draft = this.wantedRender === 'draft';
        this.wantedRender = null;
        const token = this.renderToken;
        const source = this.originalSrc || this.currentOriginalPath();
        if (!source) break;
        try {
          const rendered = await renderTranslation(source, draft);
          if (!this.isActive || token !== this.renderToken || !this.translateMode) continue;
          this.translation = rendered;
          this.isTranslated = true;
          this.showDisplay();
        } catch (e) {
          if (!this.isActive || token !== this.renderToken) continue;
          this.isTranslated = false;
          if (e instanceof NothingToTranslate) {
            // A page with no text (a splash page) leaves translation on for the pages after it
            if (this.askedHere) notify(t('kui.lens.error', { message: e.message }), 'info');
            continue;
          }
          this.translateMode = false;
          notify(t('kui.lens.error', { message: (e as Error).message }), 'error');
        }
      }
    } finally {
      this.rendering = false;
      if (this.isActive) this.setTranslateButton(false);
    }
  },
};
