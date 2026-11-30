// Collapsible sidebar sections: a click on a section heading ("Creators", "Posts", "Account"...) folds its links
// away like a tree branch, with a chevron. The folded set is remembered and lives as an attribute on <html> plus
// a small stylesheet (both set at document start too), so a folded section never flashes open on load.
// A section is known by its first link (Creators by /artists, Community by its Telegram link...), not by its
// place: the site adds entries after load (a pending-DMs notice), which used to shift the places and fold or open
// the wrong section a moment after the page appeared.
// The link of the current page stays visible inside a folded section.
// The Account heading is a link to the account page and stays one: its chevron is a button of its own beside it.
// Community is pinned to the bottom (sticky, see layout.ts) and opens upwards over the sidebar: nothing else moves.
// Our only nodes are the chevrons and that button; clicks are handled by one delegated listener, so headings
// restored from an htmx history snapshot keep working.

import { readStored, writeStored } from '../../state/gmStorage';
import { keepInHead } from '../../core/page';
import { t } from '../../i18n';

const STORE_KEY = 'ui.sidebar.collapsed';
const HTML_ATTR = 'data-kdl-sb-collapsed';
const KEY_ATTR = 'data-kdl-sb';
const CHEVRON = 'kdl-sb-chev';
const STYLE_ID = 'kdl-sb-fold';
const SKIN = 'html[data-kdl-ui~="shadcn"]';
const HEADING = '.global-sidebar > .global-sidebar-entry > .global-sidebar-entry-item.header';
const LINK_HEADING = '.global-sidebar > .global-sidebar-entry > a.global-sidebar-entry-item.account-header';
const TOGGLE = 'kdl-sb-toggle';

// Keys are "h:" + the first link's href, URI-encoded (so without spaces). Older positional keys ("s3") are
// dropped: they were the ones that pointed at the wrong section
const stored = (): string[] =>
  String(readStored<string>(STORE_KEY, '') || '').split(/\s+/).filter((key) => key.startsWith('h:'));

const cssString = (value: string): string => JSON.stringify(value.replace(/[\r\n]/g, ' '));

/** The rules for the folded sections, matched by their first link (rewritten whole on every change) */
function foldRules(keys: string[]): string {
  return keys
    .map((key) => {
      let href: string;
      try {
        href = decodeURIComponent(key.slice(2));
      } catch {
        return '';
      }
      const entry = `${SKIN} .global-sidebar > .global-sidebar-entry:has(> a.global-sidebar-entry-item[href=${cssString(href)}])`;
      return [
        `${entry} > .global-sidebar-entry-item:not(.header, .account-header, [data-kdl-active]) { display: none !important; }`,
        `${entry} > [${KEY_ATTR}] .${CHEVRON} { transform: rotate(-90deg); }`,
        `${entry}.stuck-bottom > [${KEY_ATTR}] .${CHEVRON} { transform: rotate(180deg); }`,
      ].join('\n');
    })
    .join('\n');
}

/** Puts the remembered folded set on <html> and in its stylesheet (document start and mount) */
export function syncCollapsedSections(): void {
  const keys = stored();
  const value = keys.join(' ');
  if (value) document.documentElement.setAttribute(HTML_ATTR, value);
  else document.documentElement.removeAttribute(HTML_ATTR);
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = keepInHead(document.createElement('style'));
    style.id = STYLE_ID;
    (document.head ?? document.documentElement).append(style);
  }
  const css = foldRules(keys);
  if (style.textContent !== css) style.textContent = css;
}

function keyOf(heading: Element): string | null {
  const href = heading.parentElement?.querySelector(':scope > a.global-sidebar-entry-item[href]')?.getAttribute('href');
  return href ? `h:${encodeURIComponent(href)}` : null;
}

function toggle(heading: HTMLElement): void {
  const key = heading.getAttribute(KEY_ATTR) || keyOf(heading);
  if (!key) return;
  const set = new Set(stored());
  if (set.has(key)) set.delete(key);
  else set.add(key);
  writeStored(STORE_KEY, [...set].join(' '));
  syncCollapsedSections();
  heading.setAttribute('aria-expanded', String(!set.has(key)));
}

function addChevron(parent: Element): void {
  if (parent.querySelector(`.${CHEVRON}`)) return;
  const chevron = document.createElement('span');
  chevron.className = CHEVRON;
  chevron.setAttribute('aria-hidden', 'true');
  parent.append(chevron);
}

/** The chevron button beside a heading that is a link (Account) */
function decorateLinkHeading(heading: HTMLElement, folded: Set<string>): void {
  const entry = heading.parentElement;
  const key = keyOf(heading);
  if (!entry || !key || !entry.querySelector(':scope > .global-sidebar-entry-item:not(.account-header)')) return;
  let button = entry.querySelector<HTMLButtonElement>(`:scope > .${TOGGLE}`);
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = TOGGLE;
    heading.after(button);
  }
  if (button.getAttribute(KEY_ATTR) !== key) button.setAttribute(KEY_ATTR, key);
  button.setAttribute('aria-expanded', String(!folded.has(key)));
  button.title = t('sidebar.toggleSection');
  button.setAttribute('aria-label', t('sidebar.toggleSection'));
  addChevron(button);
}

/** Marks the headings (role, chevron); idempotent, so it can run on every update */
export function decorateSidebarSections(): void {
  const folded = new Set(stored());
  document.querySelectorAll<HTMLElement>(HEADING).forEach((heading) => {
    // A heading with nothing under it has nothing to fold
    if (!heading.parentElement?.querySelector(':scope > .global-sidebar-entry-item:not(.header)')) return;
    const key = keyOf(heading);
    if (!key) return;
    if (heading.getAttribute(KEY_ATTR) !== key) heading.setAttribute(KEY_ATTR, key);
    heading.setAttribute('role', 'button');
    heading.tabIndex = 0;
    heading.setAttribute('aria-expanded', String(!folded.has(key)));
    heading.title = t('sidebar.toggleSection');
    addChevron(heading);
  });
  document.querySelectorAll<HTMLElement>(LINK_HEADING).forEach((heading) => decorateLinkHeading(heading, folded));
}

export function undecorateSidebarSections(): void {
  document.querySelectorAll(`.${TOGGLE}`).forEach((node) => node.remove());
  document.querySelectorAll(`.${CHEVRON}`).forEach((node) => node.remove());
  document.querySelectorAll<HTMLElement>(`[${KEY_ATTR}]`).forEach((heading) => {
    heading.removeAttribute(KEY_ATTR);
    heading.removeAttribute('role');
    heading.removeAttribute('tabindex');
    heading.removeAttribute('aria-expanded');
    heading.removeAttribute('title');
  });
  document.documentElement.removeAttribute(HTML_ATTR);
  document.getElementById(STYLE_ID)?.remove();
}

function onClick(event: MouseEvent): void {
  const heading = (event.target as Element | null)?.closest?.<HTMLElement>(`[${KEY_ATTR}]`);
  if (!heading || event.button !== 0) return;
  event.preventDefault();
  toggle(heading);
}

function onKey(event: KeyboardEvent): void {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const heading = (event.target as Element | null)?.closest?.<HTMLElement>(`[${KEY_ATTR}]`);
  // A real button clicks itself on these keys
  if (!heading || heading instanceof HTMLButtonElement) return;
  event.preventDefault();
  toggle(heading);
}

/** Starts folding; returns the cleanup */
export function installSidebarSections(): () => void {
  syncCollapsedSections();
  decorateSidebarSections();
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  return () => {
    document.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
    undecorateSidebarSections();
  };
}

const chevronMask = `url("data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`;

/** Skin CSS: the heading affordance (the folding rules are in the #kdl-sb-fold sheet, see syncCollapsedSections) */
export const sidebarSectionsCss = (): string => `
.global-sidebar-entry-item.header[${KEY_ATTR}] { cursor: pointer; user-select: none; border-radius: calc(var(--kdl-radius) - 2px); transition: color 0.15s ease, background-color 0.15s ease; }
.global-sidebar-entry-item.header[${KEY_ATTR}]:hover { color: var(--kdl-foreground); background: color-mix(in srgb, var(--kdl-accent) 60%, transparent); }
.global-sidebar-entry-item.header[${KEY_ATTR}]:focus-visible { outline: 2px solid var(--kdl-ring); outline-offset: -2px; }
.${CHEVRON} { flex: 0 0 auto; width: 14px; height: 14px; margin-left: auto; background: currentColor; opacity: 0.7; -webkit-mask: ${chevronMask} center / contain no-repeat; mask: ${chevronMask} center / contain no-repeat; transition: transform 0.15s ease; }
/* Account: the heading stays a link, the chevron beside it folds */
.global-sidebar > .global-sidebar-entry:has(> .${TOGGLE}) { position: relative; }
.global-sidebar > .global-sidebar-entry > .${TOGGLE} {
  position: absolute; top: 6px; right: 0; display: flex; align-items: center; justify-content: center; width: 2rem; height: 2rem;
  margin: 0; padding: 0; border: 0; border-radius: calc(var(--kdl-radius) - 2px); background: transparent;
  color: var(--kdl-muted-foreground); cursor: pointer; transition: color 0.15s ease, background-color 0.15s ease;
}
.global-sidebar > .global-sidebar-entry > .${TOGGLE}:hover { color: var(--kdl-foreground); background: color-mix(in srgb, var(--kdl-foreground) 10%, transparent); }
.global-sidebar > .global-sidebar-entry > .${TOGGLE}:focus-visible { outline: 2px solid var(--kdl-ring); outline-offset: -2px; }
.${TOGGLE} > .${CHEVRON} { margin: 0; }
/* The section pinned to the bottom (Community) opens upwards: its links sit above its heading */
.global-sidebar > .global-sidebar-entry.stuck-bottom:has(> [${KEY_ATTR}]) { display: flex; flex-direction: column; }
.global-sidebar > .global-sidebar-entry.stuck-bottom > .global-sidebar-entry-item.header[${KEY_ATTR}] { order: 1; }
`;
