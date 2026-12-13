// Fanbox supporter cards (/{service}/user/{id}/fancards): opens cards in the script's image lightbox
// and adds hover actions (download original, Google Lens search, Ask AI) like the post gallery.

import type { KdlModule } from '../../core/types';
import { lightboxModule } from '../../features/kui/lightbox';
import { lensSearchButtons } from '../../ui/components/kui/lensSearchButtons';
import { button, ensureKit, tooltip } from '../../ui/kit';
import { t } from '../../i18n';

const CARD = 'article.fancard-card';
const LINK = 'a.fancard-card__link';
const MARK = 'data-kdl-fancard';
const OWN = 'kdl-fancard-own';

let snapshotTimer = 0;

function enhance(): void {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(`${CARD}:not([${MARK}]) ${LINK}`));
  if (!links.length) return;
  ensureKit();
  links.forEach((link) => {
    const card = link.closest<HTMLElement>(CARD);
    if (!card || card.hasAttribute(MARK)) return;
    card.setAttribute(MARK, '');
    const body = card.querySelector<HTMLElement>('.dm-card__body') || card;
    const actions = document.createElement('div');
    actions.className = `kui-thumb-actions kdl-scope ${OWN}`;

    const downloadText = t('kui.media.downloadOriginal');
    const download = tooltip(
      button({
        href: link.href,
        target: '_blank',
        icon: 'download',
        variant: 'secondary',
        size: 'icon',
        download: true,
        ariaLabel: downloadText,
        className: 'kui-action-btn',
      }),
      { text: downloadText, side: 'left' }
    );
    const lens = lensSearchButtons({ url: () => link.href, side: 'left' });
    [download, lens.search, lens.ask].forEach((action) => {
      action.addEventListener('click', (e) => e.stopPropagation());
      actions.appendChild(action);
    });
    body.appendChild(actions);
  });
}

function strip(): void {
  document.querySelectorAll(`.${OWN}`).forEach((node) => node.remove());
  document.querySelectorAll(`[${MARK}]`).forEach((node) => node.removeAttribute(MARK));
}

function onClick(event: MouseEvent): void {
  if (event.button !== 0 || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const target = event.target as Element | null;
  if (target?.closest(`.${OWN}`)) return;
  const link = target?.closest<HTMLAnchorElement>(`${CARD}[${MARK}] ${LINK}`);
  if (!link) return;
  event.preventDefault();
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(`${CARD}[${MARK}] ${LINK}`));
  const index = Math.max(0, links.indexOf(link));
  lightboxModule.open(links, index);
}

const STYLES = `
.card-list__items:has(> ${CARD}[${MARK}]) {
  display: grid !important;
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  align-items: stretch;
  gap: 12px;
  width: 100%;
  max-width: none !important;
}
.card-list:has(${CARD}[${MARK}]) { max-width: none !important; width: 100%; }
${CARD}[${MARK}] {
  display: flex !important;
  flex-direction: column;
  width: auto !important;
  max-width: none !important;
  min-width: 0;
  margin: 0 !important;
}
${CARD}[${MARK}] .dm-card__body {
  position: relative;
  flex: 1 1 auto;
  padding: 0 !important;
  overflow: hidden;
}
${CARD}[${MARK}] ${LINK} {
  display: block;
  width: 100%;
  height: 100%;
  cursor: zoom-in;
}
${CARD}[${MARK}] ${LINK} img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.25s ease;
}
${CARD}[${MARK}]:hover ${LINK} img {
  transform: scale(1.02);
}
${CARD}[${MARK}] .dm-card__body:is(:hover, :focus-within) .kui-thumb-actions {
  opacity: 1;
}
${CARD}[${MARK}] .dm-card__footer {
  padding: 8px 12px !important;
  border: 0 !important;
  font-size: 12px;
  opacity: 0.85;
}
@media (hover: none), (pointer: coarse) {
  ${CARD}[${MARK}] .kui-thumb-actions { opacity: 1; }
}
`;

export const fancardsModule: KdlModule = {
  id: 'kui.fancards',
  name: 'Fancards gallery',
  description: 'On creator fancards pages: opens cards in the image viewer with download, Google Lens search and image translation on hover.',
  group: 'Lists',
  pages: ['creator'],
  defaultEnabled: true,
  styles: STYLES,
  mount(ctx) {
    enhance();
    document.addEventListener('click', onClick);
    ctx.onCleanup(() => {
      document.removeEventListener('click', onClick);
      clearTimeout(snapshotTimer);
      lightboxModule.close();
      strip();
    });
  },
  update() {
    enhance();
  },
  beforeSnapshot() {
    strip();
    snapshotTimer = window.setTimeout(enhance, 0);
  },
};
