// Direct messages (/dms, a creator's DMs tab, announcements): the site prints every message at full length, so
// one long reward post makes a card several screens tall. Here the cards become comment-like tiles in a grid: an
// avatar, the creator and service, a preview cut to a few lines with a fade, the date and a "Read" button.
// A click on a card (outside its links) opens the whole message in a side panel or a dialog, with previous /
// next, copy, translation, extracted link chips, and links to the creator.
//
// The site's nodes are only annotated (data-kdl-dm, data-kdl-dm-long) and get small nodes of ours (avatar,
// footer buttons, toolbar); everything is removed on unmount and before htmx snapshots.

import type { KdlModule, ModuleContext } from '../../core/types';
import { el } from '../../utils/dom';
import { addKitStyles, badge, button, dialog, ensureKit, kitIcon, sheet, type DialogHandle } from '../../ui/kit';
import { showMessage } from '../../ui/toast';
import { getServiceBrand, linkifyTextNodes } from '../../features/kui/embeds';
import { parseGluedUrl } from '../../utils/urlSanitizer';
import { copyToClipboard } from '../../utils/clipboard';
import { isTranslationConfigured, resolveLanguage, translateText, translationChain } from '../../services/translators';
import { appState, getSettings, state } from '../../state/store';
import { t } from '../../i18n';

const CARD = '.dm-card:not(.fancard-card)';
const MARK = 'data-kdl-dm';
const LONG = 'data-kdl-dm-long';
const OURS = 'kdl-dm-own';
const LINES: Record<string, string> = { compact: '5', normal: '9', tall: '15' };

let ctxRef: ModuleContext | null = null;
let viewer: { handle: DialogHandle; index: number; cards: HTMLElement[] } | null = null;
let snapshotTimer = 0;
let resizeObserver: ResizeObserver | null = null;

export interface CardLink {
  url: string;
  password: string | null;
}

/** Creator info from the card's header, or from the current creator page on /announcements and /dms */
function creatorOf(card: HTMLElement): { href: string; service: string; id: string; name: string; remote: string; serviceLabel: string } {
  const link = card.querySelector<HTMLAnchorElement>('.dms__user-link, .dm-card__header a[href*="/user/"]');
  const href = link?.getAttribute('href') || '';
  const match = /\/([^/]+)\/user\/([^/?#]+)/.exec(href);
  const remote = card.querySelector<HTMLAnchorElement>('.dms__remote-user-link')?.href || '';
  const serviceLabel = (card.querySelector('.dm-card__service')?.textContent || '').replace(/[()]/g, '').trim();
  if (match || link) {
    return {
      href,
      service: match?.[1] || '',
      id: match?.[2] || '',
      name: card.querySelector('.dm-card__user')?.textContent?.trim() || link?.textContent?.trim() || '',
      remote,
      serviceLabel,
    };
  }
  const pageMatch = /^\/([^/]+)\/user\/([^/?#]+)/.exec(window.location.pathname);
  if (pageMatch) {
    const [, service, id] = pageMatch;
    const headerName = document.querySelector<HTMLElement>('h1.user-header__name, .user-header__name');
    let name = '';
    if (headerName) {
      const clone = headerName.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('button, .kdl-scope, #kui-copy-username-btn').forEach((n) => n.remove());
      name = (clone.textContent || '').replace(/\s+/g, ' ').trim();
    }
    return {
      href: `/${service}/user/${id}`,
      service,
      id,
      name,
      remote: '',
      serviceLabel: service.charAt(0).toUpperCase() + service.slice(1),
    };
  }
  return { href: '', service: '', id: '', name: '', remote: '', serviceLabel: '' };
}

// The footer's own text, without our buttons
function dateOf(card: HTMLElement): string {
  const node = card.querySelector('.dm-card__added, .dm-card__footer time') || card.querySelector('.dm-card__footer');
  if (!node) return '';
  const copy = node.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(`.${OURS}`).forEach((own) => own.remove());
  return (copy.textContent || '').replace(/\s+/g, ' ').trim();
}

function avatar(service: string, id: string, className: string): HTMLElement {
  const box = el('span', { className });
  if (service && id) {
    const img = el('img', { src: `/icons/${service}/${id}`, alt: '', loading: 'lazy' }) as HTMLImageElement;
    img.addEventListener('error', () => img.remove(), { once: true });
    box.append(img);
  }
  return box;
}

export function linkifyCardContent(content: HTMLElement): void {
  linkifyTextNodes(content);
  content.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer nofollow');
  });
}

export function extractLinksFrom(container: HTMLElement | null): CardLink[] {
  if (!container) return [];
  const seen = new Map<string, CardLink>();
  container.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
    try {
      if (!a.href || !a.protocol.startsWith('http')) return;
      const glued = parseGluedUrl(a.href);
      const url = new URL(glued.url).href;
      const password = glued.password || a.dataset.kuiPassword || null;
      if (!seen.has(url)) {
        seen.set(url, { url, password });
      } else if (password && !seen.get(url)!.password) {
        seen.get(url)!.password = password;
      }
    } catch { /* ignore invalid URLs */ }
  });
  return Array.from(seen.values());
}

export function buildLinkChip(item: CardLink): HTMLAnchorElement {
  const urlObj = new URL(item.url);
  const brand = getServiceBrand(urlObj.hostname);
  const chip = button({
    href: item.url,
    target: '_blank',
    variant: 'outline',
    size: 'sm',
    className: 'kui-embed-button kdl-dmv__chip',
  }) as HTMLAnchorElement;
  chip.rel = 'noopener noreferrer nofollow';
  chip.title = item.url;

  const dot = document.createElement('span');
  dot.className = 'kui-embed-dot';
  dot.hidden = true;
  if (brand.color) dot.style.setProperty('--kui-brand', brand.color);
  const favicon = document.createElement('img');
  favicon.alt = '';
  favicon.src = `https://www.google.com/s2/favicons?sz=64&domain_url=${urlObj.origin}`;
  favicon.onerror = () => {
    favicon.remove();
    dot.hidden = false;
  };

  const label = document.createElement('span');
  label.className = 'kui-embed-button-text';
  label.textContent = brand.name;
  chip.append(favicon, dot, label);

  if (item.password) {
    chip.appendChild(badge({ text: item.password, icon: 'key-round', variant: 'secondary', className: 'kui-embed-password' }));
    chip.title = `${item.url}\n${t('kui.embeds.passwordTitle', { password: item.password })}`;
    chip.addEventListener('click', () => {
      void copyToClipboard(item.password!).then((ok) => {
        showMessage(t(ok ? 'kui.embeds.passwordCopied' : 'kui.embeds.passwordCopyFailed'), ok ? 'info' : 'warning');
      });
    });
  }
  return chip;
}

// Every card is read before any is written: marking one and then measuring the next laid the whole page out
// once per card (~500 ms for a page of messages)
function measure(cards: HTMLElement[]): void {
  const long = cards.map((card) => {
    const body = card.querySelector<HTMLElement>('.dm-card__body');
    return body ? body.scrollHeight > body.clientHeight + 4 : null;
  });
  cards.forEach((card, i) => {
    const value = long[i];
    if (value !== null && card.hasAttribute(LONG) !== value) card.toggleAttribute(LONG, value);
  });
}

function collectAllPageLinks(): CardLink[] {
  const seen = new Map<string, CardLink>();
  document.querySelectorAll<HTMLElement>(`${CARD} .dm-card__content`).forEach((content) => {
    extractLinksFrom(content).forEach((item) => {
      if (!seen.has(item.url)) seen.set(item.url, item);
      else if (item.password && !seen.get(item.url)!.password) seen.get(item.url)!.password = item.password;
    });
  });
  return Array.from(seen.values());
}

const MAX_OPEN_LINKS = 5;

export function openLinks(links: CardLink[]): void {
  const batch = links.slice(0, MAX_OPEN_LINKS);
  batch.forEach((item) => window.open(item.url, '_blank', 'noopener,noreferrer'));
  if (links.length > MAX_OPEN_LINKS) {
    showMessage(t('dms.openedPartial', { opened: batch.length, total: links.length }), 'info');
  }
}

function openAllLinksDialog(links: CardLink[]): void {
  ensureKit();
  addKitStyles('kdl-dm-viewer-styles', VIEWER_STYLES);
  const list = el('div', { className: 'kdl-dmv__all-links' });
  links.forEach((item) => {
    const row = el('div', { className: 'kdl-dmv__link-row' }, [
      buildLinkChip(item),
      el('a', { href: item.url, target: '_blank', rel: 'noopener noreferrer nofollow', className: 'kdl-dmv__link-url' }, [item.url]),
    ]);
    list.append(row);
  });
  let offset = 0;
  const openBtn = button({
    icon: 'external-link',
    label: links.length === 1
      ? t('dms.openLink')
      : t('dms.openLinksBatch', { from: 1, to: Math.min(MAX_OPEN_LINKS, links.length), total: links.length }),
    variant: 'outline',
    size: 'sm',
    onClick: () => {
      const batch = links.slice(offset, offset + MAX_OPEN_LINKS);
      batch.forEach((item) => window.open(item.url, '_blank', 'noopener,noreferrer'));
      offset += batch.length;
      if (offset >= links.length) {
        openBtn.disabled = true;
      } else {
        const nextTo = Math.min(offset + MAX_OPEN_LINKS, links.length);
        openBtn.replaceChildren(
          kitIcon('external-link'),
          document.createTextNode(t('dms.openLinksBatch', { from: offset + 1, to: nextTo, total: links.length }))
        );
      }
    },
  });
  const dlg = dialog({
    title: t('dms.allLinksTitle', { count: links.length }),
    size: 'lg',
    className: 'kdl-dmv',
    footer: [
      openBtn,
      button({
        icon: 'copy',
        label: t('dms.copyAllLinks', { count: links.length }),
        variant: 'secondary',
        size: 'sm',
        onClick: () => copyText(links.map((l) => l.url).join('\n'), t('dms.linksCopied', { count: links.length })),
      }),
    ],
  });
  dlg.body.append(list);
  dlg.open();
}

function syncToolbar(): void {
  const list = document.querySelector<HTMLElement>(`.card-list__items:has(> ${CARD})`);
  if (!list) return;
  const links = collectAllPageLinks();
  const existing = list.parentElement?.querySelector<HTMLElement>('.kdl-dm-toolbar');
  if (!links.length) {
    existing?.remove();
    return;
  }
  if (existing) {
    const copyBtn = existing.querySelector<HTMLButtonElement>('.kdl-dm-toolbar-copy');
    const showBtn = existing.querySelector<HTMLButtonElement>('.kdl-dm-toolbar-show');
    if (copyBtn) copyBtn.replaceChildren(kitIcon('copy'), document.createTextNode(t('dms.copyAllLinks', { count: links.length })));
    if (showBtn) showBtn.replaceChildren(kitIcon('link'), document.createTextNode(t('dms.showAllLinks', { count: links.length })));
    return;
  }
  ensureKit();
  const bar = el('div', { className: `${OURS} kdl-dm-toolbar kdl-scope` }, [
    button({
      icon: 'copy',
      label: t('dms.copyAllLinks', { count: links.length }),
      variant: 'outline',
      size: 'sm',
      className: 'kdl-dm-toolbar-copy',
      onClick: () => {
        const current = collectAllPageLinks();
        copyText(current.map((l) => l.url).join('\n'), t('dms.linksCopied', { count: current.length }));
      },
    }),
    button({
      icon: 'link',
      label: t('dms.showAllLinks', { count: links.length }),
      variant: 'outline',
      size: 'sm',
      className: 'kdl-dm-toolbar-show',
      onClick: () => openAllLinksDialog(collectAllPageLinks()),
    }),
  ]);
  list.before(bar);
}

export async function translateContainer(content: HTMLElement, btn: HTMLButtonElement, isTextOnly = false): Promise<void> {
  if (content.dataset.kdlDmOriginal !== undefined) {
    content.innerHTML = content.dataset.kdlDmOriginal;
    delete content.dataset.kdlDmOriginal;
    btn.dataset.state = 'idle';
    const label = t('kui.translate.translate');
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.replaceChildren(kitIcon('languages'), ...(isTextOnly ? [] : [document.createTextNode(label)]));
    return;
  }
  const srcText = plainText(content);
  if (!srcText) return;
  btn.disabled = true;
  btn.replaceChildren(kitIcon('loader-circle', 'kdl-ui-spin'));
  try {
    await getSettings();
    const cacheKey = `${translationChain(state.settings).join()}:${resolveLanguage(state.settings.translationLanguage).code}:${srcText}`;
    const translated = appState.translationCache[cacheKey] ?? (await translateText(srcText, state.settings));
    appState.translationCache[cacheKey] = translated;
    content.dataset.kdlDmOriginal = content.innerHTML;
    content.innerText = translated;
    btn.dataset.state = 'translated';
    const label = t('kui.translate.showOriginal');
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.replaceChildren(kitIcon('undo-2'), ...(isTextOnly ? [] : [document.createTextNode(label)]));
  } catch (error: any) {
    btn.dataset.state = 'idle';
    const label = t('kui.translate.translate');
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.replaceChildren(kitIcon('languages'), ...(isTextOnly ? [] : [document.createTextNode(label)]));
    showMessage(t('kui.translate.failed', { message: error.message }), 'error');
  } finally {
    btn.disabled = false;
  }
}

const MAX_CARD_CHIPS = 4;

function buildCardChips(cardLinks: CardLink[], card: HTMLElement): HTMLElement {
  const wrap = el('div', { className: `${OURS} kdl-dm-chips kdl-scope` });
  const visible = cardLinks.slice(0, MAX_CARD_CHIPS);
  visible.forEach((item) => wrap.append(buildLinkChip(item)));
  if (cardLinks.length > MAX_CARD_CHIPS) {
    const more = el('button', {
      type: 'button',
      className: 'kdl-dm-btn kdl-dm-chips-more',
      title: t('dms.showAllLinks', { count: cardLinks.length }),
      onclick: (e: MouseEvent) => {
        e.stopPropagation();
        open(card);
      },
    }, [`+${cardLinks.length - MAX_CARD_CHIPS}`]);
    wrap.append(more);
  }
  return wrap;
}

function syncCardChips(): void {
  const showChips = ctxRef?.settings.get<boolean>('linkChips') !== false;
  document.querySelectorAll<HTMLElement>(`${CARD}[${MARK}]`).forEach((card) => {
    card.querySelector('.kdl-dm-chips')?.remove();
    if (!showChips) return;
    const content = card.querySelector<HTMLElement>('.dm-card__content');
    const cardLinks = extractLinksFrom(content);
    if (!cardLinks.length) return;
    const footer = card.querySelector('.dm-card__footer');
    const chips = buildCardChips(cardLinks, card);
    if (footer) footer.before(chips);
    else card.append(chips);
  });
}

function enhance(): void {
  const cards = Array.from(document.querySelectorAll<HTMLElement>(`${CARD}:not([${MARK}])`));
  const canTranslate = state.settings.showTranslateButton && isTranslationConfigured(state.settings);
  const showChips = ctxRef?.settings.get<boolean>('linkChips') !== false;
  if (cards.length) ensureKit();
  cards.forEach((card) => {
    card.setAttribute(MARK, '');
    const { service, id } = creatorOf(card);
    const header = card.querySelector('.dm-card__header');
    header?.prepend(avatar(service, id, `${OURS} kdl-dm-avatar`));
    const content = card.querySelector<HTMLElement>('.dm-card__content');
    if (content) linkifyCardContent(content);

    const footer = card.querySelector('.dm-card__footer') || card;
    const actions = el('span', { className: `${OURS} kdl-dm-card-actions` });
    const cardLinks = extractLinksFrom(content);
    if (cardLinks.length > 0) {
      if (showChips) {
        const chips = buildCardChips(cardLinks, card);
        if (footer !== card) footer.before(chips);
        else card.append(chips);
      }
      const openLabel = cardLinks.length === 1
        ? t('dms.openLink')
        : t('dms.openLinks', { count: Math.min(MAX_OPEN_LINKS, cardLinks.length) });
      const openLinksBtn = el('button', {
        type: 'button',
        className: 'kdl-dm-btn',
        title: openLabel,
        ariaLabel: openLabel,
        onclick: (e: MouseEvent) => {
          e.stopPropagation();
          openLinks(cardLinks);
        },
      }, [kitIcon('external-link')]);
      const copyLinksBtn = el('button', {
        type: 'button',
        className: 'kdl-dm-btn',
        title: t('dms.copyCardLinks', { count: cardLinks.length }),
        ariaLabel: t('dms.copyCardLinks', { count: cardLinks.length }),
        onclick: (e: MouseEvent) => {
          e.stopPropagation();
          copyText(cardLinks.map((l) => l.url).join('\n'), t('dms.linksCopied', { count: cardLinks.length }));
        },
      }, [kitIcon('link'), el('span', {}, [String(cardLinks.length)])]);
      actions.append(openLinksBtn, copyLinksBtn);
    }
    if (canTranslate && content) {
      const trBtn = el('button', {
        type: 'button',
        className: 'kdl-dm-btn kdl-dm-translate',
        title: t('kui.translate.translate'),
        ariaLabel: t('kui.translate.translate'),
        onclick: (e: MouseEvent) => {
          e.stopPropagation();
          void translateContainer(content, trBtn, true);
        },
      }, [kitIcon('languages')]);
      actions.append(trBtn);
    }
    const read = el('button', { type: 'button', className: 'kdl-dm-read' }, [t('dms.read')]);
    actions.append(read);
    footer.append(actions);
    resizeObserver?.observe(card);
  });
  if (cards.length) measure(cards);
  syncToolbar();
}

function undo(): void {
  if (viewer?.handle.isOpen()) viewer.handle.close();
  document.querySelectorAll<HTMLElement>(`${CARD} .dm-card__content[data-kdl-dm-original]`).forEach((content) => {
    content.innerHTML = content.dataset.kdlDmOriginal!;
    delete content.dataset.kdlDmOriginal;
  });
  document.querySelectorAll(`.${OURS}`).forEach((node) => node.remove());
  document.querySelectorAll(`[${MARK}]`).forEach((card) => {
    card.removeAttribute(MARK);
    card.removeAttribute(LONG);
  });
  resizeObserver?.disconnect();
}

export function copyText(text: string, message = t('dms.copied')): void {
  if (typeof GM_setClipboard === 'function') GM_setClipboard(text);
  else void navigator.clipboard?.writeText(text);
  showMessage(message, 'success');
}

/** Message text with line breaks kept (paragraphs and <br>) */
function plainText(content: HTMLElement): string {
  const copy = content.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  copy.querySelectorAll('p, li, div').forEach((block) => block.append('\n\n'));
  return (copy.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

function render(): void {
  if (!viewer) return;
  const { handle, cards, index } = viewer;
  const card = cards[index];
  if (!card) return;
  const who = creatorOf(card);
  const content = card.querySelector<HTMLElement>('.dm-card__content');
  const title = handle.element.querySelector('.kdl-ui-dialog__title');
  if (title) title.textContent = who.name || t('dms.message');

  const subText = [who.serviceLabel, dateOf(card)].filter(Boolean).join(' · ');
  const hasMeta = !!(who.name || subText || (who.service && who.id));
  const meta = hasMeta
    ? el('div', { className: 'kdl-dmv__meta' }, [
        who.service && who.id ? avatar(who.service, who.id, 'kdl-dmv__avatar') : null,
        (who.name || subText)
          ? el('div', { className: 'kdl-dmv__who' }, [
              who.name ? el('div', { className: 'kdl-dmv__name' }, [who.name]) : null,
              subText ? el('div', { className: 'kdl-dmv__sub' }, [subText]) : null,
            ])
          : null,
      ])
    : null;
  const links = (who.href || who.remote)
    ? el('div', { className: 'kdl-dmv__links' }, [
        who.href ? button({ href: who.href, label: t('dms.creator'), icon: 'external-link', variant: 'outline', size: 'sm' }) : null,
        who.remote ? button({ href: who.remote, target: '_blank', label: who.serviceLabel || t('dms.original'), icon: 'link', variant: 'ghost', size: 'sm' }) : null,
      ])
    : null;

  const text = el('div', { className: 'kdl-dmv__content' });
  if (content) {
    text.append(...Array.from(content.cloneNode(true).childNodes));
    linkifyCardContent(text);
  }

  const showChips = ctxRef?.settings.get<boolean>('linkChips') !== false;
  const extracted = showChips ? extractLinksFrom(text) : [];
  const chips = extracted.length > 0
    ? el('div', { className: 'kdl-dmv__chips' }, extracted.map(buildLinkChip))
    : null;

  handle.body.replaceChildren(...[meta, links, chips, text].filter(Boolean) as Node[]);
  handle.body.scrollTop = 0;

  const footerChildren = Array.from(handle.footer.children) as HTMLElement[];
  const [prev, counter, next, translateBtn, copy] = footerChildren;
  (prev as HTMLButtonElement).disabled = index === 0;
  (next as HTMLButtonElement).disabled = index >= cards.length - 1;
  counter.textContent = t('dms.position', { index: index + 1, total: cards.length });
  if (translateBtn) {
    const canTr = isTranslationConfigured(state.settings);
    translateBtn.hidden = !canTr;
    (translateBtn as HTMLButtonElement).disabled = false;
    translateBtn.dataset.state = 'idle';
    translateBtn.replaceChildren(kitIcon('languages'), document.createTextNode(t('kui.translate.translate')));
    translateBtn.onclick = () => void translateContainer(text, translateBtn as HTMLButtonElement);
  }
  copy.onclick = () => content && copyText(plainText(text));
  // The card behind follows, so closing lands where the reader stopped
  card.scrollIntoView({ block: 'nearest' });
}

function step(delta: number): void {
  if (!viewer) return;
  const index = viewer.index + delta;
  if (index < 0 || index >= viewer.cards.length) return;
  viewer.index = index;
  render();
}

function open(card: HTMLElement): void {
  const ctx = ctxRef;
  if (!ctx) return;
  ensureKit();
  addKitStyles('kdl-dm-viewer-styles', VIEWER_STYLES);
  const cards = Array.from(document.querySelectorAll<HTMLElement>(`${CARD}[${MARK}]`));
  const footer = [
    button({ icon: 'chevron-left', variant: 'outline', size: 'icon', ariaLabel: t('dms.prev'), title: t('dms.prev'), onClick: () => step(-1) }),
    el('span', { className: 'kdl-dmv__count' }),
    button({ icon: 'chevron-right', variant: 'outline', size: 'icon', ariaLabel: t('dms.next'), title: t('dms.next'), onClick: () => step(1) }),
    button({ icon: 'languages', label: t('kui.translate.translate'), variant: 'outline', size: 'sm', className: 'kdl-dmv__translate' }),
    button({ icon: 'copy', label: t('dms.copy'), variant: 'secondary', size: 'sm', className: 'kdl-dmv__copy' }),
  ];
  const narrow = window.matchMedia('(max-width: 640px)').matches;
  const options = {
    title: t('dms.message'),
    footer,
    className: 'kdl-dmv',
    onClose: () => {
      window.removeEventListener('keydown', onKey, true);
      viewer = null;
    },
  };
  const handle = ctx.settings.get<string>('viewer') === 'dialog'
    ? dialog({ ...options, size: 'lg' })
    : sheet({ ...options, side: narrow ? 'bottom' : 'right' });
  viewer = { handle, cards, index: Math.max(0, cards.indexOf(card)) };
  handle.open();
  window.addEventListener('keydown', onKey, true);
  render();
}

function onKey(event: KeyboardEvent): void {
  if (!viewer || event.altKey || event.ctrlKey || event.metaKey) return;
  const target = event.composedPath()[0] as HTMLElement | undefined;
  if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowUp' && event.shiftKey) step(-1);
  else if (event.key === 'ArrowRight' || event.key === 'ArrowDown' && event.shiftKey) step(1);
  else return;
  // The site pages the list with the arrow keys too: the open message takes them
  event.preventDefault();
  event.stopImmediatePropagation();
}

function onClick(event: MouseEvent): void {
  if (event.button !== 0 || event.defaultPrevented) return;
  const target = event.target as Element | null;
  const card = target?.closest<HTMLElement>(`${CARD}[${MARK}]`);
  if (!card) return;
  // Links and a text selection keep working as usual
  if (!target?.closest('.kdl-dm-read') && target?.closest('a, button, input, select, textarea, video, audio')) return;
  if (String(window.getSelection() || '').trim()) return;
  event.preventDefault();
  open(card);
}

function onKeyOpen(event: KeyboardEvent): void {
  if (event.key !== 'Enter') return;
  const body = (event.target as Element | null)?.closest?.('.dm-card__body');
  const card = body?.closest<HTMLElement>(`${CARD}[${MARK}]`);
  if (!card) return;
  event.preventDefault();
  open(card);
}

function syncLines(ctx: ModuleContext): void {
  const lines = LINES[ctx.settings.get<string>('preview')] || LINES.normal;
  document.documentElement.style.setProperty('--kdl-dm-lines', lines);
  measure(Array.from(document.querySelectorAll<HTMLElement>(`${CARD}[${MARK}]`)));
}

const STYLES = `
.card-list__items:has(> ${CARD}[${MARK}]) {
  display: grid !important;
  grid-template-columns: repeat(auto-fill, minmax(min(340px, 100%), 1fr));
  align-items: stretch;
  gap: 12px;
  width: 100%;
  max-width: none !important;
}
.card-list:has(${CARD}[${MARK}]) { max-width: none !important; width: 100%; }
.kdl-dm-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
${CARD}[${MARK}] {
  display: flex !important;
  flex-direction: column;
  width: auto !important;
  max-width: none !important;
  min-width: 0;
  margin: 0 !important;
  cursor: pointer;
}
${CARD}[${MARK}] > * { padding-left: 16px !important; padding-right: 16px !important; }
${CARD}[${MARK}] .dm-card__header {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding-top: 14px !important;
  padding-bottom: 4px !important;
  border: 0 !important;
}
${CARD}[${MARK}] .dm-card__header a { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-decoration: none; }
${CARD}[${MARK}] .dm-card__user { font-size: 14px; font-weight: 600; }
${CARD}[${MARK}] .dm-card__service { font-size: 12px; opacity: 0.7; }
.kdl-dm-avatar {
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  border-radius: 9999px;
  background: var(--kdl-muted, rgba(127, 127, 127, 0.25));
  overflow: hidden;
}
.kdl-dm-avatar > img { display: block; width: 100%; height: 100%; object-fit: cover; }
${CARD}[${MARK}] .dm-card__body {
  flex: 1 1 auto;
  max-height: calc(var(--kdl-dm-lines, 9) * 1.55em + 8px);
  padding-top: 4px !important;
  padding-bottom: 4px !important;
  overflow: hidden;
  font-size: 14px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
${CARD}[${MARK}][${LONG}] .dm-card__body {
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 3em), transparent);
  mask-image: linear-gradient(to bottom, #000 calc(100% - 3em), transparent);
}
${CARD}[${MARK}] .dm-card__body img { max-width: 100%; height: auto; }
${CARD}[${MARK}] .dm-card__content p { margin: 0 0 0.5em; }
${CARD}[${MARK}] .dm-card__footer {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  padding-top: 8px !important;
  padding-bottom: 12px !important;
  border: 0 !important;
  font-size: 12px;
  opacity: 0.85;
}
.kdl-dm-card-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
}
.kdl-dm-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  padding-top: 6px !important;
  padding-bottom: 2px !important;
}
.kdl-dm-chips .kdl-dmv__chip,
.kdl-dm-chips .kdl-dmv__chip:visited {
  height: 26px;
  min-height: 26px;
  max-width: 180px;
  padding: 0 8px;
  color: var(--kdl-foreground, inherit) !important;
  font-size: 12px;
  gap: 5px;
  text-decoration: none;
}
.kdl-dm-chips .kdl-dmv__chip img, .kdl-dm-chips .kdl-dmv__chip .kui-embed-dot {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  border-radius: 3px;
  object-fit: contain;
}
.kdl-dm-chips .kdl-dmv__chip .kui-embed-dot {
  width: 7px;
  height: 7px;
  margin: 0 2px;
  border-radius: 9999px;
  background: var(--kui-brand, var(--kdl-muted-foreground));
}
.kdl-dm-chips .kdl-dmv__chip .kui-embed-button-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kdl-dm-chips .kdl-dmv__chip .kui-embed-password {
  max-width: 90px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
}
.kdl-dm-chips-more {
  height: 26px;
  padding: 0 8px;
  font-size: 12px;
}
.kdl-dm-read, .kdl-dm-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border: 1px solid var(--kdl-border, rgba(127, 127, 127, 0.4));
  border-radius: calc(var(--kdl-radius, 8px) - 2px);
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 500;
  cursor: pointer;
}
.kdl-dm-btn { padding: 4px 8px; }
.kdl-dm-btn svg { width: 13px; height: 13px; }
.kdl-dm-read:hover, .kdl-dm-btn:hover { background: var(--kdl-accent, rgba(127, 127, 127, 0.2)); }
${CARD}[${MARK}]:not([${LONG}]) .kdl-dm-read { opacity: 0.6; }
`;

// Kit shadow root: the viewer panel
const VIEWER_STYLES = `
.kdl-ui-sheet.kdl-dmv.kdl-ui-sheet--right { width: min(620px, 100vw); max-width: 620px; }
.kdl-dmv .kdl-ui-dialog__footer { justify-content: flex-start; align-items: center; gap: 6px; flex-wrap: wrap; }
.kdl-dmv .kdl-dmv__translate { margin-left: auto; }
.kdl-dmv .kdl-dmv__translate[hidden] + .kdl-dmv__copy { margin-left: auto; }
.kdl-dmv__count { min-width: 5ch; font-size: 13px; color: var(--kdl-muted-foreground); text-align: center; font-variant-numeric: tabular-nums; }
.kdl-dmv__meta { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
.kdl-dmv__avatar { flex: 0 0 auto; width: 44px; height: 44px; border-radius: 9999px; background: var(--kdl-muted); overflow: hidden; }
.kdl-dmv__avatar > img { display: block; width: 100%; height: 100%; object-fit: cover; }
.kdl-dmv__who { min-width: 0; }
.kdl-dmv__name { font-size: 15px; font-weight: 600; }
.kdl-dmv__sub { font-size: 12px; color: var(--kdl-muted-foreground); }
.kdl-dmv__links { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.kdl-dmv__chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.kdl-dmv__chip { max-width: 260px; text-decoration: none; }
.kdl-dmv__chip img, .kdl-dmv__chip .kui-embed-dot { width: 14px; height: 14px; flex-shrink: 0; border-radius: 3px; object-fit: contain; }
.kdl-dmv__chip .kui-embed-dot { width: 8px; height: 8px; margin: 0 3px; border-radius: 9999px; background: var(--kui-brand, var(--kdl-muted-foreground)); }
.kdl-dmv__chip .kui-embed-button-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kdl-dmv__chip .kui-embed-password { max-width: 120px; overflow: hidden; text-overflow: ellipsis; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-weight: 500; }
.kdl-dmv__all-links { display: flex; flex-direction: column; gap: 8px; max-height: 60vh; overflow-y: auto; }
.kdl-dmv__link-row { display: flex; align-items: center; gap: 10px; min-width: 0; }
.kdl-dmv__link-row .kdl-dmv__chip { flex-shrink: 0; }
.kdl-dmv__link-url { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--kdl-muted-foreground); text-decoration: none; }
.kdl-dmv__link-url:hover { color: var(--kdl-foreground); text-decoration: underline; }
.kdl-dmv__content {
  padding: 14px 16px;
  border: 1px solid var(--kdl-border);
  border-radius: var(--kdl-radius);
  background: color-mix(in srgb, var(--kdl-muted) 45%, transparent);
  font-size: 14px;
  line-height: 1.65;
  overflow-wrap: anywhere;
  white-space: normal;
  user-select: text;
}
.kdl-dmv__content p { margin: 0 0 0.75em; }
.kdl-dmv__content p:last-child { margin-bottom: 0; }
.kdl-dmv__content ul, .kdl-dmv__content ol { margin: 0.25em 0 0.75em; padding-left: 1.25em; }
.kdl-dmv__content a { color: var(--kdl-primary); text-decoration: underline; text-underline-offset: 2px; }
.kdl-dmv__content img, .kdl-dmv__content video { max-width: 100%; height: auto; border-radius: calc(var(--kdl-radius) - 2px); }
`;

export const dmsViewerModule: KdlModule = {
  id: 'dms.viewer',
  name: 'Messages as cards',
  description:
    'On DM and announcement pages: messages become a grid of even cards with an avatar, clickable links, translation, and a short preview; a click opens the whole message in a side panel or a dialog.',
  group: 'Lists',
  pages: 'any',
  defaultEnabled: true,
  settings: [
    {
      key: 'preview', label: 'Preview length', type: 'select', default: 'normal',
      options: [{ value: 'compact', label: 'Short (5 lines)' }, { value: 'normal', label: 'Medium (9 lines)' }, { value: 'tall', label: 'Long (15 lines)' }],
    },
    {
      key: 'viewer', label: 'Open messages in', type: 'select', default: 'sheet',
      options: [{ value: 'sheet', label: 'Side panel' }, { value: 'dialog', label: 'Dialog' }],
    },
    {
      key: 'linkChips', label: 'Show links as chips',
      hint: 'Extract external links as clickable chips at the top of the message while keeping the original text intact.',
      type: 'boolean', default: true,
    },
  ],
  styles: STYLES,
  mount(ctx) {
    ctxRef = ctx;
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver((records) => measure(records.map((record) => record.target as HTMLElement)));
    }
    syncLines(ctx);
    ctx.settings.onChange('preview', () => syncLines(ctx));
    ctx.settings.onChange('linkChips', () => {
      syncCardChips();
      if (viewer) render();
    });
    enhance();
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyOpen);
    ctx.onCleanup(() => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeyOpen);
      clearTimeout(snapshotTimer);
      undo();
      resizeObserver = null;
      document.documentElement.style.removeProperty('--kdl-dm-lines');
      ctxRef = null;
    });
  },
  update() {
    enhance();
  },
  beforeSnapshot() {
    undo();
    snapshotTimer = window.setTimeout(enhance, 0);
  },
};
