// Community is pinned to the sidebar's bottom edge and, when the sidebar is too short, lies over the entries
// behind it (see layout.ts). Those entries are clipped where it starts instead of being covered by a background:
// on a translucent sidebar (the home page, user themes) a second layer of it shows as a darker box.
// Until this runs, Community has the sidebar's own background (layout.ts), except on the home page (pages.ts).

const BAR = '.global-sidebar';
const ENTRIES = `${BAR} > .global-sidebar-entry`;
const CLIPPED = 'data-kdl-sb-clipped';

function clip(): void {
  const pinned = document.querySelector<HTMLElement>(`${ENTRIES}.stuck-bottom`);
  if (!pinned) return;
  // Hidden (a theme can do that): nothing to clip. One pixel more for the line above it
  const edge = pinned.offsetHeight ? pinned.getBoundingClientRect().top - 1 : Infinity;
  const entries = Array.from(document.querySelectorAll<HTMLElement>(ENTRIES)).filter((entry) => entry !== pinned);
  const hidden = entries.map((entry) => Math.max(0, entry.getBoundingClientRect().bottom - edge));
  entries.forEach((entry, i) => {
    // The other sides keep room for focus rings
    const value = hidden[i] > 0 ? `inset(-8px -8px ${hidden[i]}px)` : '';
    if (entry.style.clipPath !== value) entry.style.clipPath = value;
  });
  if (!pinned.hasAttribute(CLIPPED)) pinned.setAttribute(CLIPPED, '');
}

// Its callback runs before the paint, so folding and opening sections never show a frame of overlapping text
let observer: ResizeObserver | null = null;

/** Follows the entries that are there now; idempotent, so it can run on every update */
export function syncSidebarOverlap(): void {
  if (!observer) return;
  const current = observer;
  current.disconnect();
  document.querySelectorAll(`${BAR}, ${ENTRIES}`).forEach((node) => current.observe(node));
  clip();
}

/** Starts clipping; returns the cleanup */
export function installSidebarOverlap(): () => void {
  observer = new ResizeObserver(clip);
  // Captured: the sidebar's own scroll (wide screens) does not bubble; the phone drawer scrolls with the document
  const onScroll = (event: Event): void => {
    if (event.target === document || (event.target as Element).matches?.(BAR)) clip();
  };
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  syncSidebarOverlap();
  return () => {
    document.removeEventListener('scroll', onScroll, { capture: true });
    observer?.disconnect();
    observer = null;
    document.querySelectorAll<HTMLElement>(ENTRIES).forEach((entry) => entry.style.removeProperty('clip-path'));
    document.querySelectorAll(`[${CLIPPED}]`).forEach((node) => node.removeAttribute(CLIPPED));
  };
}

/** Skin CSS: once the entries are clipped, Community needs no background */
export const sidebarOverlapCss = (): string => `
.global-sidebar > .global-sidebar-entry.stuck-bottom[${CLIPPED}] { background: none; }
`;
