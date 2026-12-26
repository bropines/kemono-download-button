// Faster navigation: the next page starts loading when a link is pressed, not when it is released.
//
// The sites navigate with htmx (hx-boost): a click on a link sends a request and swaps the answer into #main.
// Between pressing a button (or touching the screen) and the click the browser reports ~100 ms pass; with the
// optional hover setting it is more. This module asks for the page at that earlier moment, with the same headers
// htmx would send, and when htmx then makes its request for the same address the answer already in hand is
// given to it instead of asking the server again.
//
// htmx is private to the site's bundle, so the answer is handed over through the one seam it offers: the
// XMLHttpRequest of a request is in `htmx:beforeSend` before it is sent. Only that one object is touched (never
// XMLHttpRequest itself): its send() waits for our fetch and then reports the fetched page as its own response.
// Whatever goes wrong (the fetch fails, the answer is not a 200, a redirect elsewhere), the real send() runs
// and htmx gets its answer from the server as if this module were not there.
//
// The optional idle and hover modes can fetch pages the reader never opens.
// Keep speculative work bounded and never write HTML to persistent storage.

import type { KdlModule, ModuleContext } from '../../core/types';
import { warmPostCreator } from './creatorWarm';

const ID = 'nav.prefetch';
// A pressed link is followed within moments; a hovered one may be after a while
const FRESH_MS = 15000;
const CREATOR_MS = 45000;
const CREATOR = /^\/[\w-]+\/user\/[^/?]+\/?$/;
const MAX_KEPT = 6;
const FETCH_MS = 8000;
const MAX_LOADING = 2;
const HOVER_MS = 110;
// Same-origin addresses that are files or endpoints, not pages; and links that do something when followed
const NOT_A_PAGE = /^\/(data|thumbnail|api|static|icons|banners)\/|\.[a-z0-9]{2,5}$/i;
const HAS_EFFECT = /log-?out|sign-?out|delete|remove|revoke|unlink/i;

interface Page {
  status: number;
  url: string;
  body: string;
  headers: Headers;
}

interface Entry {
  at: number;
  lifetime: number;
  reusable: boolean;
  claimed: boolean;
  source?: string;
  cookies?: string;
  loading: boolean;
  page: Promise<Page | null>;
  controller: AbortController;
}

const entries = new Map<string, Entry>();
let mounted = false;
const retryAfter = new Map<string, number>();

function invalidate(): void {
  retryAfter.clear();
  entries.forEach((entry) => entry.controller.abort());
  entries.clear();
}

// Only retain a plain creator landing page in memory. Never replay htmx commands
// or a response that requires revalidation or depends on the referring page.
function reuseMs(page: Page): number {
  const control = page.headers.get('cache-control') || '';
  if (page.body.length > 1024 * 1024 || /no-store|private|no-cache/i.test(control)) return 0;
  if (/\*|authorization|hx-current-url/i.test(page.headers.get('vary') || '')) return 0;
  let command = false;
  page.headers.forEach((_, name) => { if (name.startsWith('hx-')) command = true; });
  if (command) return 0;
  const age = control.match(/\bmax-age\s*=\s*"?(\d+)/i);
  return age ? Math.min(CREATOR_MS, Number(age[1]) * 1000) : CREATOR_MS;
}

const keyOf = (url: URL): string => url.pathname + url.search;

// A Vary: Cookie response can only finish the navigation started on the
// current page. Never hand it to another post or persist the cookie snapshot.
function matches(entry: Entry): boolean {
  return (!entry.source || entry.source === window.location.href) &&
    (entry.cookies === undefined || entry.cookies === document.cookie);
}

function prune(): void {
  const now = Date.now();
  entries.forEach((entry, key) => {
    if (now - entry.at >= entry.lifetime || !matches(entry)) drop(key);
  });
  // Oldest first
  while (entries.size > MAX_KEPT) drop(entries.keys().next().value as string);
}

function drop(key: string): void {
  const entry = entries.get(key);
  if (!entry) return;
  if (!entry.claimed) entry.controller.abort();
  entries.delete(key);
}

function saveData(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return connection?.saveData === true;
}

/** The link's address when a plain click on it makes htmx load a page into the site's content */
function pageUrl(link: HTMLAnchorElement): URL | null {
  if (document.body?.getAttribute('hx-boost') !== 'true') return null;
  if (!link.hasAttribute('href') || link.hasAttribute('download') || (link.target && link.target !== '_self')) return null;
  if (link.closest('[hx-boost="false"]') || link.hasAttribute('hx-get') || link.hasAttribute('hx-post')) return null;
  let url: URL;
  try {
    url = new URL(link.href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return null;
  if (NOT_A_PAGE.test(url.pathname) || HAS_EFFECT.test(url.pathname) || link.classList.contains('logout')) return null;
  // The page that is open, or a jump within it
  if (url.pathname === window.location.pathname && url.search === window.location.search) return null;
  return url;
}

// What htmx sends for a boosted link: the server answers these with the page's content only
function requestHeaders(link: HTMLAnchorElement): Record<string, string> {
  const headers: Record<string, string> = { 'HX-Request': 'true', 'HX-Boosted': 'true', 'HX-Current-URL': window.location.href };
  const target = link.closest('[hx-target]')?.getAttribute('hx-target') || '';
  if (/^#[\w-]+$/.test(target)) headers['HX-Target'] = target.slice(1);
  return headers;
}

// The hand-over needs htmx's own objects: only where the script runs in the page's world (as the link boost in
// src/core/boostLinks.ts does). htmx keeps its data on the elements it processed; seeing it proves the world is
// shared. Elsewhere (Firefox sandboxes) nothing is fetched ahead: it would only be a second request.
let sharedWorld: boolean | null = null;
function sharesPageWorld(link: HTMLAnchorElement): boolean {
  if (sharedWorld !== null) return sharedWorld;
  if ((window as unknown as { wrappedJSObject?: unknown }).wrappedJSObject) return (sharedWorld = false);
  const seen = (node: Element | null): boolean => !!node && !!(node as unknown as Record<string, unknown>)['htmx-internal-data'];
  // Not decided while htmx has not started yet
  if (seen(link) || seen(document.body)) sharedWorld = true;
  return sharedWorld === true;
}

export function prefetchCreator(link: HTMLAnchorElement): void {
  if (mounted && !document.hidden && !saveData()) prefetch(link, true);
}

function prefetch(link: HTMLAnchorElement, background = false): void {
  const url = pageUrl(link);
  if (!url || !sharesPageWorld(link)) return;
  const key = keyOf(url);
  const creator = CREATOR.test(key);
  if (background && !creator) return;
  if (background && (retryAfter.get(key) ?? 0) > Date.now()) return;
  prune();
  if (entries.has(key)) return;
  let loading = 0;
  entries.forEach((entry) => {
    if (entry.loading) loading++;
  });
  if (loading >= (background ? 1 : MAX_LOADING)) return;
  const controller = new AbortController();
  if (background) {
    retryAfter.delete(key);
    retryAfter.set(key, Date.now() + CREATOR_MS);
    if (retryAfter.size > MAX_KEPT) retryAfter.delete(retryAfter.keys().next().value as string);
  }
  // The deadline covers body consumption too. Resolve even if a userscript
  // host's fetch wrapper ignores AbortSignal.
  const timeout = setTimeout(() => controller.abort(), FETCH_MS);
  const cancelled = new Promise<null>((resolve) => controller.signal.addEventListener('abort', () => resolve(null), { once: true }));
  const result = fetch(key, {
    headers: requestHeaders(link), credentials: 'same-origin', signal: controller.signal,
    priority: background ? 'low' : 'auto',
  }).then(async (response): Promise<Page | null> => {
    if (response.status !== 200 || response.url !== url.origin + key) return null;
    if (!/text\/html/i.test(response.headers.get('content-type') || '')) return null;
    return { status: response.status, url: response.url, body: await response.text(), headers: response.headers };
  }).catch(() => null);
  const entry: Entry = {
    at: Date.now(),
    lifetime: FRESH_MS,
    reusable: false,
    claimed: false,
    source: creator ? window.location.href : undefined,
    cookies: creator ? document.cookie : undefined,
    loading: true,
    controller,
    page: Promise.race([result, cancelled]).then((page) => {
      clearTimeout(timeout);
      entry.loading = false;
      if (entries.get(key) !== entry) return entry.claimed ? page : null;
      const lifetime = creator && page ? reuseMs(page) : 0;
      entry.reusable = lifetime > 0 && !/cookie/i.test(page?.headers.get('vary') || '');
      if (entry.reusable) entry.source = undefined;
      if (lifetime) entry.lifetime = entry.reusable ? lifetime : Math.min(FRESH_MS, lifetime);
      if (!page || (background && !lifetime)) entries.delete(key);
      return page;
    }),
  };
  entries.set(key, entry);
  prune();
}

const define = (target: object, name: string, value: unknown): void => {
  Object.defineProperty(target, name, { configurable: true, get: () => value });
};

/** Makes this one request object report the fetched page as its response, then announces it the way a real one does */
function deliver(xhr: XMLHttpRequest, page: Page): void {
  const lines: string[] = [];
  page.headers.forEach((value, name) => lines.push(`${name}: ${value}`));
  define(xhr, 'readyState', 4);
  define(xhr, 'status', page.status);
  define(xhr, 'statusText', 'OK');
  define(xhr, 'responseURL', page.url);
  define(xhr, 'response', page.body);
  define(xhr, 'responseText', page.body);
  xhr.getResponseHeader = (name: string) => page.headers.get(name);
  xhr.getAllResponseHeaders = () => lines.join('\r\n');
  xhr.dispatchEvent(new ProgressEvent('load'));
  xhr.dispatchEvent(new ProgressEvent('loadend'));
}

function onBeforeSend(event: Event): void {
  const detail = (event as CustomEvent).detail as
    | { xhr?: XMLHttpRequest; boosted?: boolean; requestConfig?: { verb?: string }; pathInfo?: { finalRequestPath?: string; requestPath?: string } }
    | undefined;
  const xhr = detail?.xhr;
  const path = detail?.pathInfo?.finalRequestPath || detail?.pathInfo?.requestPath;
  // Only the request a followed link makes: the same address asked for in another way is not ours to answer
  const verb = detail?.requestConfig?.verb?.toLowerCase();
  if (verb && verb !== 'get') return invalidate();
  if (!xhr || !path || !detail?.boosted || verb !== 'get') return;
  let key: string;
  try {
    const url = new URL(path, window.location.href);
    if (url.origin !== window.location.origin) return;
    key = keyOf(url);
  } catch {
    return;
  }
  const entry = entries.get(key);
  if (!entry) return;
  if (Date.now() - entry.at >= entry.lifetime || !matches(entry)) return drop(key);
  entry.claimed = true;

  const send = xhr.send;
  const abort = xhr.abort;
  let aborted = false;
  let sent = false;
  xhr.send = function (this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null): void {
    if (sent) return;
    sent = true;
    xhr.dispatchEvent(new ProgressEvent('loadstart'));
    void entry.page.then((page) => {
      if (aborted) return;
      // Back to being an ordinary request
      xhr.abort = abort;
      if (!page || entry.controller.signal.aborted || !matches(entry)) {
        send.call(xhr, body);
        return;
      }
      if (!entry.reusable && entries.get(key) === entry) entries.delete(key);
      try {
        deliver(xhr, page);
      } catch (error) {
        console.error('[KDL] prefetched page could not be handed to htmx:', error);
      }
    });
  };
  // htmx aborts a request another one replaces: a request that was never sent would not say so by itself
  xhr.abort = function (this: XMLHttpRequest): void {
    if (aborted) return;
    aborted = true;
    abort.call(xhr);
    if (sent) {
      xhr.dispatchEvent(new ProgressEvent('abort'));
      xhr.dispatchEvent(new ProgressEvent('loadend'));
    }
  };
}

function linkOf(event: Event): HTMLAnchorElement | null {
  return (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]') ?? null;
}

function onPointerDown(event: PointerEvent): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = linkOf(event);
  if (link) prefetch(link);
}

let hoverTimer: ReturnType<typeof setTimeout> | undefined;
let hovered: HTMLAnchorElement | null = null;

function onPointerOver(ctx: ModuleContext, event: PointerEvent): void {
  if (event.pointerType !== 'mouse' || !ctx.settings.get<boolean>('hover') || saveData()) return;
  const link = linkOf(event);
  if (link === hovered) return;
  hovered = link;
  clearTimeout(hoverTimer);
  // Resting on the link, not passing over it
  if (link) hoverTimer = setTimeout(() => hovered === link && link.isConnected && prefetch(link), HOVER_MS);
}

let warmPath = '';
let cancelWarm: (() => void) | undefined;

function scheduleWarm(ctx: ModuleContext): void {
  if (!mounted) return;
  warmPath = window.location.pathname;
  cancelWarm?.();
  cancelWarm = ctx.settings.get<boolean>('warmCreator') ? warmPostCreator(prefetchCreator) : undefined;
}

export const navPrefetchModule: KdlModule = {
  id: ID,
  name: 'Faster navigation',
  description:
    'Starts loading links on press and briefly reuses eligible creator pages in this tab.',
  group: 'Interface',
  pages: 'any',
  defaultEnabled: true,
  settings: [
    {
      key: 'warmCreator',
      label: 'Preload the creator page while reading a post',
      hint: 'May request one extra page per post. Skipped on slow connections or with data saver on.',
      type: 'boolean',
      default: true,
    },
    {
      key: 'hover',
      label: 'Also when the pointer rests on a link',
      hint: 'Pages you point at start loading before you click. Faster, but the site gets requests for pages you may not open. Off with the browser data saver.',
      type: 'boolean',
      default: false,
    },
  ],
  mount(ctx) {
    // Sites without htmx navigation (kemono.cr is a single-page app): nothing to speed up this way
    if (document.body?.getAttribute('hx-boost') !== 'true' || typeof fetch !== 'function' || typeof AbortController !== 'function') return;
    mounted = true;
    scheduleWarm(ctx);
    ctx.settings.onChange('warmCreator', () => scheduleWarm(ctx));
    const over = (event: PointerEvent): void => onPointerOver(ctx, event);
    document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
    document.addEventListener('pointerover', over, { capture: true, passive: true });
    document.addEventListener('htmx:beforeSend', onBeforeSend, true);
    document.addEventListener('submit', invalidate, true);
    document.addEventListener('kdl:account-change', invalidate);
    ctx.onCleanup(() => {
      document.removeEventListener('pointerdown', onPointerDown, { capture: true });
      document.removeEventListener('pointerover', over, { capture: true });
      document.removeEventListener('htmx:beforeSend', onBeforeSend, true);
      clearTimeout(hoverTimer);
      hovered = null;
      document.removeEventListener('submit', invalidate, true);
      document.removeEventListener('kdl:account-change', invalidate);
      mounted = false;
      cancelWarm?.();
      cancelWarm = undefined;
      retryAfter.clear();
      entries.forEach((_, key) => drop(key));
    });
  },
  update(ctx) {
    if (window.location.pathname !== warmPath) scheduleWarm(ctx);
  },
};
