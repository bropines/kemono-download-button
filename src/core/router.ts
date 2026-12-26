import { state } from '../state/store';
import { PageInfo } from './types';
import { detectPage, detectSite, keepOwnHeadNodes, pageFromDom, pageFromUrl, resolveRoot, writePageAttributes } from './page';
import { attachRuntime, bootEarlyFor, isModuleEnabled, snapshotMounted, syncModules, unmountPageScoped, updateMounted } from './registry';
import { cloak, cloaksWithoutRedesign, onReveal, reveal } from './cloak';
import { scheduleSkeletonCapture } from './skeletonStore';
import { installLinkBoost } from './boostLinks';
import { finishSectionSwap, installCreatorSwap, isSectionRequestSwap, isSectionSwap, planSectionSwap, takeSectionRestore } from './creatorSwap';

let current: PageInfo;
let root: Element;
let lastPath: string | null = null;
let started = false;
const pageChangeListeners = new Set<(page: PageInfo) => void>();

/** Called after every pathname change, once the new page is detected (before modules mount) */
export function onPageChange(fn: (page: PageInfo) => void): () => void {
  pageChangeListeners.add(fn);
  return () => pageChangeListeners.delete(fn);
}

export function getCurrentPage(): PageInfo {
  return current || detectPage();
}

function refreshRoot(): void {
  if (!root || !root.isConnected || root === document.body) root = resolveRoot();
}

function setPage(page: PageInfo): void {
  current = page;
  writePageAttributes(page);
}

// ---- Navigation ----

// ---- Back/forward ----

// Where htmx put the scroll of the page it restored from its history cache. It scrolls there itself, but right
// after the swap: before the modules have reworked the page (blocks added above, the tag list still short), so
// the position is put right again once they have, and once more as the page is shown.
let restoreScroll: number | null = null;
let restoreTimer: ReturnType<typeof setTimeout> | undefined;

/** The scroll position a history restore is going back to, while that restore is being set up (else null) */
export function getRestoreScroll(): number | null {
  return restoreScroll;
}

/** A module that put back more of the page than htmx kept (appended list pages) names the real position */
export function setRestoreScroll(scroll: number): void {
  if (restoreScroll !== null) restoreScroll = scroll;
}

function applyRestoreScroll(): void {
  if (restoreScroll === null) return;
  if (Math.abs(window.scrollY - restoreScroll) > 1) window.scrollTo(0, restoreScroll);
}

function endRestoreScroll(): void {
  applyRestoreScroll();
  clearTimeout(restoreTimer);
  restoreScroll = null;
}

// Back/forward to a page htmx no longer has cached: it asks the server, and the old page stays in the DOM under
// the new address until the answer is swapped in. Nothing is mounted on it meanwhile.
let awaitingHistory = false;
let historyTimer: ReturnType<typeof setTimeout> | undefined;
const HISTORY_LOAD_MAX_MS = 10000;

function historyLoadDone(): void {
  awaitingHistory = false;
  clearTimeout(historyTimer);
}

function reconcile(): void {
  if (awaitingHistory) return;
  // The full pass below covers mutations from the swap. Keep later mutations (including async site widgets).
  if (mutationTimer !== null) clearTimeout(mutationTimer);
  mutationTimer = null;
  mutationEpoch++;
  refreshRoot();
  const path = window.location.pathname;
  if (path !== lastPath) {
    unmountPageScoped();
    lastPath = path;
    setPage(detectPage());
    pageChangeListeners.forEach((fn) => {
      try {
        fn(current);
      } catch (error) {
        console.error('[KDL] page change listener failed:', error);
      }
    });
    syncModules();
    // Modules mounted for 'any' page stay mounted across the navigation: they still need to see the new page now,
    // not on the next unrelated mutation
    updateMounted();
    applyRestoreScroll();
    revealPage();
    return;
  }
  // Same path (query change, partial swap, history restore of the same page): re-detect, keep what still matches
  const page = detectPage();
  if (page.type !== current.type) setPage(page);
  syncModules();
  updateMounted();
  applyRestoreScroll();
  // Not a new page: no new snapshot (an open panel or a typed filter is not how the page loads)
  reveal();
}

// The new page content is in the DOM but not painted yet: keep it hidden until the modules reworked it
// (its skeleton only if that takes long: the page is in the DOM already, a few frames from being shown)
function cloakNewPage(path: string | null = null): void {
  const where = path || window.location.pathname;
  if (isModuleEnabled('ui.shadcn')) cloak(where, false, 'late');
  else if (cloaksWithoutRedesign(where)) cloak(where, false, 'none');
}

// Shown: a fresh snapshot of it for the next visit's skeleton (with the redesign only)
function revealPage(): void {
  reveal();
  if (isModuleEnabled('ui.shadcn')) scheduleSkeletonCapture();
}

let navTimer: ReturnType<typeof setTimeout> | null = null;

// One htmx navigation fires beforeSwap, afterSwap, afterSettle and pushState: coalesce them into one pass
function scheduleReconcile(delay = 50): void {
  if (navTimer) clearTimeout(navTimer);
  navTimer = setTimeout(() => {
    navTimer = null;
    reconcile();
  }, delay);
}

// A page of the same creator swapped in under its header (src/core/creatorSwap.ts): the header and the tabs row
// stay on screen, so the page is set up right now, in the task of the swap, not 50 ms or a settle later: the
// modules' header additions and the skin's tabs row are back before the next frame is painted. Only the part
// under the tabs is hidden until then (and given the skeleton if that takes long). For back/forward this runs
// at htmx:historyRestore, in the task of the restore too, once its scroll position is known.
function setUpSectionSwap(path: string | null): void {
  finishSectionSwap();
  cloak(path || window.location.pathname, false, 'late', true);
  if (navTimer) clearTimeout(navTimer);
  navTimer = null;
  reconcile();
  // Once more: blocks placed relative to the tabs row (similar creators, the overview) ran before the skin lifted
  // the new tabs into it, which put them above the row; on screen that was the row jumping down and back
  updateMounted();
}

// Unmount before the old DOM goes away, so modules can restore it (video player, gallery) while it still exists
function leaveIfPathChanges(nextPath: string | null): void {
  if (nextPath === null || nextPath !== window.location.pathname) unmountPageScoped();
}

// The address changed and the page for it is not set up yet: let its modules get ready (registry.bootEarlyFor)
function prepareNextPage(): void {
  const path = window.location.pathname;
  if (path === lastPath) return;
  const type = pageFromUrl(path);
  if (type !== 'other') bootEarlyFor({ type, site: detectSite(), path });
}

function pathOf(url: string | URL | null | undefined): string | null {
  if (url == null) return null;
  try {
    return new URL(String(url), window.location.href).pathname;
  } catch {
    return null;
  }
}

// htmx 1.x/2.x put the destination in pathInfo; fall back to the xhr. Unknown means "assume a new page"
function htmxNextPath(event: Event): string | null {
  const detail = (event as CustomEvent).detail || {};
  return (
    pathOf(detail.pathInfo?.responsePath) ||
    pathOf(detail.pathInfo?.finalRequestPath) ||
    pathOf(detail.pathInfo?.requestPath) ||
    pathOf(detail.xhr?.responseURL) ||
    null
  );
}

// A swap replaces the page only when its target holds our root; favourite/comment/pagination partials do not
function swapReplacesPage(event: Event): boolean {
  const target = (event as CustomEvent).detail?.target as Element | undefined;
  refreshRoot();
  return !target || target === root || target.contains(root);
}

// The new #main is in the DOM but not painted yet: point <html data-kdl-page> at it now, so page-scoped
// rules (restyle themes) match on the first frame instead of after the coalesced reconcile
function writeEarlyPageAttributes(event: Event): boolean {
  const target = (event as CustomEvent).detail?.target as Element | undefined;
  // An outerHTML swap leaves the event on the old, now detached #main
  const replacedMain = !!target && !target.isConnected && target.matches('#main, main');
  if (!replacedMain && !swapReplacesPage(event)) return false;
  const path = htmxNextPath(event) || window.location.pathname;
  const fromUrl = pageFromUrl(path);
  writePageAttributes({ type: fromUrl === 'other' ? pageFromDom() : fromUrl, site: detectSite(), path });
  return true;
}

// Debug only. Correlate by XHR so background requests never skew a page timing.
// No URLs, API results or session details are logged.
function installNavigationTiming(): void {
  const starts = new WeakMap<XMLHttpRequest, number>();
  let page: { start: number; response: number; swapped?: number } | undefined;
  document.addEventListener('htmx:beforeRequest', (event) => {
    const detail = (event as CustomEvent).detail;
    if (state.settings.enableDebugLogging && detail?.boosted && detail.xhr) starts.set(detail.xhr, performance.now());
  }, true);
  document.addEventListener('htmx:beforeSwap', (event) => {
    const xhr = (event as CustomEvent).detail?.xhr;
    const start = starts.get(xhr);
    if (start !== undefined && swapReplacesPage(event)) page = { start, response: performance.now() };
  }, true);
  document.addEventListener('htmx:afterSwap', (event) => {
    if (page && starts.get((event as CustomEvent).detail?.xhr) === page.start) page.swapped ??= performance.now();
  }, true);
  onReveal(() => {
    const sample = page;
    page = undefined;
    if (!sample?.swapped || !state.settings.enableDebugLogging) return;
    const ready = performance.now();
    console.debug('[KDL] navigation', {
      page: current.type, responseMs: Math.round(sample.response - sample.start),
      swapMs: Math.round(sample.swapped - sample.response),
      setupMs: Math.round(ready - sample.swapped), totalMs: Math.round(ready - sample.start),
    });
  });
}

function installNavigationHooks(): void {
  installNavigationTiming();
  installLinkBoost();
  document.addEventListener('htmx:beforeHistorySave', () => snapshotMounted());
  // Capture on window runs before the site's own beforeSwap listener on document (see keepOwnHeadNodes)
  window.addEventListener('htmx:beforeSwap', keepOwnHeadNodes, true);
  // A page of the same creator only replaces the part under the tabs (src/core/creatorSwap.ts): decided before
  // the other listeners look at the target. With the redesign only: its tabs row and its cloak are needed.
  installCreatorSwap(() => isModuleEnabled('ui.shadcn') && isModuleEnabled('ui.shadcn.creator'));
  window.addEventListener('htmx:beforeSwap', (event) => {
    refreshRoot();
    if (isModuleEnabled('ui.shadcn')) planSectionSwap(event, root, htmxNextPath(event));
  }, true);
  document.addEventListener('htmx:beforeSwap', (event) => {
    if (swapReplacesPage(event)) leaveIfPathChanges(htmxNextPath(event));
  });
  document.addEventListener('htmx:afterSwap', (event) => {
    if (isSectionSwap(event)) {
      if (isSectionRequestSwap(event)) {
        restoreScroll = null;
        setUpSectionSwap(htmxNextPath(event));
      } else finishSectionSwap();
      return;
    }
    if (writeEarlyPageAttributes(event)) {
      // A new page starts at the top (a history restore names its position after this, in htmx:historyRestore)
      restoreScroll = null;
      cloakNewPage(htmxNextPath(event));
    }
    scheduleReconcile();
  });
  // The last event of a swap: the page is final, nothing more to wait for (the 50 ms above only gather the
  // events of one navigation; every one of them is spent with the new page hidden)
  document.addEventListener('htmx:afterSettle', () => scheduleReconcile(0));
  document.addEventListener('htmx:historyCacheMiss', () => {
    awaitingHistory = true;
    if (navTimer) clearTimeout(navTimer);
    navTimer = null;
    clearTimeout(historyTimer);
    // The answer never came (offline, an aborted request): set up whatever is on screen
    historyTimer = setTimeout(() => {
      historyLoadDone();
      scheduleReconcile(0);
    }, HISTORY_LOAD_MAX_MS);
  });
  for (const failed of ['htmx:historyCacheMissError', 'htmx:historyCacheMissLoadError']) {
    document.addEventListener(failed, () => {
      historyLoadDone();
      scheduleReconcile(0);
    });
  }
  document.addEventListener('htmx:historyRestore', (event) => {
    historyLoadDone();
    const scroll = Number((event as CustomEvent).detail?.item?.scroll);
    clearTimeout(restoreTimer);
    restoreScroll = Number.isFinite(scroll) && scroll > 0 ? scroll : null;
    // Without a cloak (the redesign off) nothing announces the reveal: forget the position soon anyway (and do
    // not go back to it then: the user may be scrolling already)
    if (restoreScroll !== null) restoreTimer = setTimeout(() => (restoreScroll = null), 1500);
    // A cached page of the same creator went in under the kept header (src/core/creatorSwap.ts)
    if (takeSectionRestore() && isModuleEnabled('ui.shadcn')) setUpSectionSwap(window.location.pathname);
    else cloakNewPage();
    // htmx scrolls in a zero timeout it set just before this event: ours runs right after it
    scheduleReconcile(0);
  });
  onReveal(endRestoreScroll);
  window.addEventListener('popstate', () => {
    if (window.location.pathname !== lastPath) unmountPageScoped();
    prepareNextPage();
    scheduleReconcile();
  });

  // Query/hash-only updates keep the current page (and a playing video) alive
  const wrap = (original: History['pushState']): History['pushState'] =>
    function (this: History, ...args: Parameters<History['pushState']>) {
      const next = pathOf(args[2]);
      if (next !== null) leaveIfPathChanges(next);
      original.apply(this, args);
      prepareNextPage();
      scheduleReconcile();
    };
  history.pushState = wrap(history.pushState);
  history.replaceState = wrap(history.replaceState);
}

// ---- Mutations ----

// A node is ours when its id or any class carries the kdl-/kui- prefix. For ancestors only a *leading*
// prefix counts: site elements get marker classes such as `kui-processed` appended after their own
const OWN_NODE = '[id^="kdl-"], [id^="kui-"], [class^="kdl-"], [class*=" kdl-"], [class^="kui-"], [class*=" kui-"]';
const OWN_ANCESTOR = '[id^="kdl-"], [id^="kui-"], [class^="kdl-"], [class^="kui-"]';

const isOwnNode = (node: Node): boolean => (node instanceof Element ? node.matches(OWN_NODE) : false);

function isOwnMutation(mutation: MutationRecord): boolean {
  const target = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
  if (target?.closest(OWN_ANCESTOR)) return true;
  for (const node of mutation.addedNodes) if (!isOwnNode(node)) return false;
  for (const node of mutation.removedNodes) if (!isOwnNode(node)) return false;
  return mutation.addedNodes.length + mutation.removedNodes.length > 0;
}

// Content changes inside the root count; outside it only top-level ones (an htmx body swap, a replaced #main)
function isRelevant(mutation: MutationRecord): boolean {
  if (isOwnMutation(mutation)) return false;
  const target = mutation.target;
  if (!root.isConnected) return true;
  return root.contains(target) || target === document.body || target === document.documentElement;
}

const DEBOUNCE_MS = 120;
const MAX_WAIT_MS = 600;
let mutationTimer: ReturnType<typeof setTimeout> | null = null;
let firstPendingAt = 0;
let mutationEpoch = 0;

// rAF never fires in a background tab: a timer stands in so tabs opened in the background still get set up
function nextFrame(fn: () => void): void {
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    fn();
  };
  requestAnimationFrame(run);
  setTimeout(run, 250);
}

function flushMutations(): void {
  const epoch = mutationEpoch;
  nextFrame(() => {
    if (epoch !== mutationEpoch) return;
    refreshRoot();
    if (window.location.pathname !== lastPath) {
      reconcile();
      return;
    }
    // URL said nothing and the page rendered late (kemono.cr SPA): the DOM may name the page now
    if (current.type === 'other') {
      const fromDom = pageFromDom();
      if (fromDom !== 'other') {
        setPage({ ...current, type: fromDom });
        syncModules();
      }
    }
    updateMounted();
  });
}

function onMutations(mutations: MutationRecord[]): void {
  if (!root || !mutations.some(isRelevant)) return;
  const now = Date.now();
  if (!mutationTimer) firstPendingAt = now;
  else clearTimeout(mutationTimer);
  const wait = now - firstPendingAt >= MAX_WAIT_MS ? 0 : DEBOUNCE_MS;
  mutationTimer = setTimeout(() => {
    mutationTimer = null;
    flushMutations();
  }, wait);
}

// ---- Start ----

/** Detect the page, mount matching modules, then follow navigations and mutations. Idempotent. */
export function startRouter(): void {
  if (started) return;
  started = true;
  root = resolveRoot();
  lastPath = window.location.pathname;
  setPage(detectPage());
  attachRuntime({ page: () => current, root: () => root });
  installNavigationHooks();
  pageChangeListeners.forEach((fn) => fn(current));
  syncModules();
  new MutationObserver(onMutations).observe(document.body, { childList: true, subtree: true });
}
