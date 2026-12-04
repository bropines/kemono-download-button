// Sidebar width (wide screens): drag its right edge, or use the arrow keys on it; a double click resets it.
// The width is a variable on <html>, set at document start too, so the page never shifts after it appears.
// The handle is on <body>, not in the sidebar (which scrolls). htmx history snapshots may bring a copy of it
// back without listeners, so everything is handled by delegated listeners.

import { readStored, writeStored } from '../../state/gmStorage';
import { t } from '../../i18n';

export const SIDEBAR_WIDTH_KEY = 'ui.sidebar.width';
export const SIDEBAR_WIDTH = { min: 176, max: 320, default: 192 };
const VAR = '--kdl-sk-sidebar-w';
const HANDLE = 'kdl-sb-resizer';
const DRAGGING = 'data-kdl-sb-resizing';
const KEY_STEP = 8;

const clamp = (width: number): number => Math.round(Math.min(SIDEBAR_WIDTH.max, Math.max(SIDEBAR_WIDTH.min, width)));

function storedWidth(): number {
  const value = Number(readStored<number>(SIDEBAR_WIDTH_KEY, SIDEBAR_WIDTH.default));
  return Number.isFinite(value) ? clamp(value) : SIDEBAR_WIDTH.default;
}

let current = SIDEBAR_WIDTH.default;

function apply(width: number): void {
  current = clamp(width);
  document.documentElement.style.setProperty(VAR, `${current}px`);
  document.querySelector(`.${HANDLE}`)?.setAttribute('aria-valuenow', String(current));
}

// During a drag the width goes straight onto the three elements that use it, and onto <html> once at the end: a
// variable on <html> restyles every element of the page, and the site's :has() rules make that ~16 ms a frame.
// The content is only moved when it is pushed aside now (not in overlay mode, whose rules win over the variable).
interface Live { sidebar: HTMLElement | null; content: HTMLElement | null; handle: HTMLElement | null }

function liveTargets(): Live {
  const content = document.querySelector<HTMLElement>('.content-wrapper.shifted');
  const pushed = !!content && Math.round(parseFloat(getComputedStyle(content).marginLeft)) === current;
  return {
    sidebar: document.querySelector<HTMLElement>('.global-sidebar'),
    content: pushed ? content : null,
    handle: document.querySelector<HTMLElement>(`body > .${HANDLE}`),
  };
}

function applyLive(live: Live, width: number): void {
  current = clamp(width);
  const px = `${current}px`;
  live.sidebar?.style.setProperty('width', px);
  live.content?.style.setProperty('margin-left', px);
  live.handle?.style.setProperty('left', `${current - 4}px`);
}

function endLive(live: Live): void {
  live.sidebar?.style.removeProperty('width');
  live.content?.style.removeProperty('margin-left');
  live.handle?.style.removeProperty('left');
}

function save(width: number): void {
  apply(width);
  writeStored(SIDEBAR_WIDTH_KEY, current);
}

/** Puts the remembered width on <html> (document start and mount) */
export const syncSidebarWidth = (): void => apply(storedWidth());

/** Adds the handle when it is missing; idempotent */
export function ensureSidebarHandle(): void {
  if (!document.body || !document.querySelector('.global-sidebar')) return;
  let handle = document.querySelector<HTMLElement>(`body > .${HANDLE}`);
  if (!handle) {
    handle = document.createElement('div');
    handle.className = HANDLE;
    handle.tabIndex = 0;
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-valuemin', String(SIDEBAR_WIDTH.min));
    handle.setAttribute('aria-valuemax', String(SIDEBAR_WIDTH.max));
    document.body.append(handle);
  }
  handle.setAttribute('aria-valuenow', String(current));
  const label = t('sidebar.resize');
  if (handle.title !== label) {
    handle.title = label;
    handle.setAttribute('aria-label', label);
  }
}

const handleOf = (event: Event): HTMLElement | null =>
  (event.target as Element | null)?.closest?.<HTMLElement>(`.${HANDLE}`) ?? null;

/** Starts resizing; returns the cleanup */
export function installSidebarResize(): () => void {
  let drag: { id: number; offset: number; moved: boolean; live: Live } | null = null;

  const onDown = (event: PointerEvent): void => {
    const handle = handleOf(event);
    if (!handle || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, offset: current - event.clientX, moved: false, live: liveTargets() };
    document.documentElement.setAttribute(DRAGGING, '');
  };
  const onMove = (event: PointerEvent): void => {
    if (!drag || event.pointerId !== drag.id) return;
    drag.moved = true;
    applyLive(drag.live, event.clientX + drag.offset);
  };
  const stop = (): void => {
    if (!drag) return;
    const { moved, live } = drag;
    drag = null;
    // The variable first, then the inline sizes off: the page never sees the old width in between
    if (moved) save(current);
    endLive(live);
    document.documentElement.removeAttribute(DRAGGING);
  };
  const onEnd = (event: PointerEvent): void => {
    if (drag && event.pointerId === drag.id) stop();
  };
  const onDouble = (event: MouseEvent): void => {
    if (handleOf(event)) save(SIDEBAR_WIDTH.default);
  };
  const onKey = (event: KeyboardEvent): void => {
    if (!handleOf(event) || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === 'ArrowLeft') save(current - KEY_STEP);
    else if (event.key === 'ArrowRight') save(current + KEY_STEP);
    else if (event.key === 'Home') save(SIDEBAR_WIDTH.min);
    else if (event.key === 'End') save(SIDEBAR_WIDTH.max);
    else return;
    event.preventDefault();
    // Not the site's paginator keys (left / right turn the page)
    event.stopPropagation();
  };

  syncSidebarWidth();
  ensureSidebarHandle();
  document.addEventListener('pointerdown', onDown);
  document.addEventListener('pointermove', onMove);
  document.addEventListener('pointerup', onEnd);
  document.addEventListener('pointercancel', onEnd);
  // The handle left the page mid-drag: the pointer's events may never come
  document.addEventListener('lostpointercapture', onEnd);
  document.addEventListener('dblclick', onDouble);
  window.addEventListener('keydown', onKey, true);
  return () => {
    stop();
    document.removeEventListener('pointerdown', onDown);
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onEnd);
    document.removeEventListener('pointercancel', onEnd);
    document.removeEventListener('lostpointercapture', onEnd);
    document.removeEventListener('dblclick', onDouble);
    window.removeEventListener('keydown', onKey, true);
    document.querySelectorAll(`.${HANDLE}`).forEach((node) => node.remove());
    document.documentElement.style.removeProperty(VAR);
  };
}

/** Skin CSS. The overlay-sidebar rules (layout.ts) select on <html> too, so they win over these */
export const sidebarResizeCss = (): string => `
.${HANDLE} { display: none; }
@media (min-width: 1021px) {
  .global-sidebar { width: var(${VAR}, 12rem); }
  .global-sidebar.retracted { margin-left: calc(-1 * var(${VAR}, 12rem)); }
  .content-wrapper.shifted { margin-left: var(${VAR}, 12rem); }
  body:has(.global-sidebar:not(.retracted)) > .${HANDLE} {
    display: block; position: fixed; z-index: 31; top: 0; bottom: 0; left: calc(var(${VAR}, 12rem) - 4px); width: 8px;
    cursor: col-resize; touch-action: none; outline: none;
  }
  .${HANDLE}::after {
    content: ''; position: absolute; top: 0; bottom: 0; left: 3px; width: 2px;
    background: var(--kdl-ring); opacity: 0; transition: opacity 0.15s ease;
  }
  .${HANDLE}:is(:hover, :focus-visible)::after { opacity: 1; }
  html[${DRAGGING}] .${HANDLE}::after { opacity: 1; }
  html[${DRAGGING}] body * { cursor: col-resize !important; user-select: none !important; }
  html[${DRAGGING}] :is(.global-sidebar, .content-wrapper) { transition: none !important; }
  html.kdl-art-view body:has(.global-sidebar) > .${HANDLE} { display: none; }
}
`;
