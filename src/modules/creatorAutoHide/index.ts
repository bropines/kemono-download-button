import type { KdlModule } from '../../core/types';
import { t } from '../../i18n';
import { button, kitScope, LAYERS } from '../../ui/kit';

const MARK = 'data-kdl-auto-header';
const ROOT = '.site-section--user[' + MARK + ']';
const TOGGLE = 'kdl-profile-toggle';
let mounted: { header: HTMLElement; row: HTMLElement; cleanup: () => void } | null = null;

function clear(): void {
  mounted?.cleanup();
  mounted = null;
}

// Keep the site's header and the skin's tabs as direct children for creatorSwap and block ordering.
function sync(): void {
  const section = document.querySelector<HTMLElement>('#main > .site-section--user');
  const header = section?.querySelector<HTMLElement>(':scope > header.user-header');
  const row = section?.querySelector<HTMLElement>(':scope > .kdl-sk-tabs-row');
  if (!section || !header || !row || !/^\/[^/]+\/user\/[^/]+\/?$/.test(location.pathname)) return clear();
  if (mounted?.header === header && mounted.row === row) return;
  clear();

  const events = new AbortController();
  const options = { signal: events.signal };
  const label = t('creator.headerToggle');
  const trigger = button({ icon: 'chevron-down', variant: 'secondary', size: 'icon', ariaLabel: label, title: label });
  const holder = kitScope([trigger], { tag: 'span', className: TOGGLE });
  row.prepend(holder);
  let open = false;
  const show = (next: boolean, edge = false): void => {
    if (next) section.style.setProperty('--kdl-profile-top', (row.offsetTop + row.offsetHeight) + 'px');
    open = next;
    section.setAttribute(MARK, next ? (edge ? 'edge' : 'open') : 'closed');
    trigger.setAttribute('aria-expanded', String(next));
  };
  show(false);
  trigger.addEventListener('click', (event) => {
    show(!open);
    if (open && event.detail === 0) header.querySelector<HTMLElement>('a[href],button:not(:disabled)')?.focus({ preventScroll: true });
  }, options);

  const inside = (target: EventTarget | null) => target instanceof Node && (row.contains(target) || header.contains(target));
  row.addEventListener('pointerover', (event) => {
    if (!open && event.pointerType === 'mouse' && !holder.contains(event.target as Node)) {
      show(true, event.clientY <= 5 && row.getBoundingClientRect().bottom < 0);
    }
  }, options);
  for (const part of [row, header]) {
    part.addEventListener('pointerleave', (event) => {
      if (open && event.pointerType === 'mouse' && !inside(event.relatedTarget) && !header.matches(':focus-within')) show(false);
    }, options);
    part.addEventListener('focusout', (event) => {
      if (open && !inside(event.relatedTarget)) show(false);
    }, options);
  }
  document.addEventListener('pointerdown', (event) => {
    if (open && !inside(event.target)) show(false);
  }, options);
  document.addEventListener('keydown', (event) => {
    if (!open || event.key !== 'Escape' || event.defaultPrevented) return;
    if (header.matches(':focus-within')) trigger.focus({ preventScroll: true });
    show(false);
  }, options);
  const close = () => { if (open) show(false); };
  window.addEventListener('scroll', close, { ...options, passive: true });
  window.addEventListener('resize', close, options);
  mounted = { header, row, cleanup() {
    events.abort();
    holder.remove();
    section.removeAttribute(MARK);
    section.style.removeProperty('--kdl-profile-top');
  } };
}

export const creatorAutoHideModule: KdlModule = {
  id: 'creator.autoHide',
  name: 'Auto-hide creator header',
  description: 'On the Posts tab, hover at the top edge or over the tabs, or press the arrow to show the profile.',
  group: 'Lists',
  pages: ['creator'],
  requires: ['ui.shadcn.creator'],
  defaultEnabled: false,
  styles: `
${ROOT} { position: relative; }
${ROOT} > .kdl-sk-tabs-row { gap: 6px; align-items: center; position: relative; }
${ROOT} > .kdl-sk-tabs-row::before { content: ""; position: absolute; inset: -32px 0 100%; }
@media (hover: hover) and (pointer: fine) {
  ${ROOT} > .kdl-sk-tabs-row::after { content: ""; position: fixed; inset: 0 20% auto; height: 5px; z-index: ${LAYERS.overlay}; }
}
${ROOT}[${MARK}="edge"] > header.user-header { position: fixed; top: 0; }
${ROOT} .${TOGGLE} { flex: none; }
${ROOT} .${TOGGLE} [aria-expanded="true"] svg { transform: rotate(180deg); }
${ROOT} > header.user-header {
  position: absolute; inset-inline: 0; top: var(--kdl-profile-top, 0px); margin-block: 0;
  z-index: ${LAYERS.overlay}; max-height: 75dvh; overflow: auto;
  box-shadow: var(--kdl-shadow-sm); background: var(--kdl-card);
}
${ROOT}[${MARK}="closed"] > header.user-header { display: none; }
`,
  mount(ctx) {
    sync();
    ctx.onCleanup(clear);
  },
  update: sync,
  beforeSnapshot: clear,
};
