import { PROJECT_REPO_URL } from '../config/constants';
import { readStored, writeStored } from '../state/gmStorage';
import { gmXmlhttpRequestWithRetries } from '../utils/http';
import { scriptVersion } from '../utils/version';

// Replaced in postbuild per mirror. Never take an installation URL from a network response.
export const installUrl = '__KDL_INSTALL_URL__';
const INTERVAL = 6 * 60 * 60 * 1000;
const KEY = 'scriptUpdates.';
const VERSION = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
export interface Release { version: string; notes: string }

export function newer(version: string, current = scriptVersion()): boolean {
  if (!VERSION.test(version) || !VERSION.test(current)) return false;
  const installed = current.split('.').map(Number);
  for (const [i, n] of version.split('.').map(Number).entries()) {
    if (n !== installed[i]) return n > installed[i];
  }
  return false;
}

function valid(value: unknown): value is Release {
  const item = value as Release | null;
  return typeof item?.version === 'string' && VERSION.test(item.version) &&
    typeof item.notes === 'string' && item.notes.length <= 8000;
}

export function latestRelease(): Release | null {
  const item = readStored<Release | null>(KEY + 'release', null);
  return valid(item) && newer(item.version) ? item : null;
}

function reminderDelay(item: Release): number {
  const later = readStored<{ version: string; until: number } | null>(KEY + 'later', null);
  const delay = later?.version === item.version ? later.until - Date.now() : 0;
  return delay > 0 && delay <= INTERVAL ? delay : 0;
}

function eligible(): Release | null {
  const item = latestRelease();
  if (!item || readStored<string>(KEY + 'skip', '') === item.version) return null;
  return item;
}

export function pendingRelease(): Release | null {
  const item = eligible();
  return item && !reminderDelay(item) ? item : null;
}

export function markNotified(version: string): void {
  writeStored(KEY + 'notice', { version, at: Date.now() });
}

export function deferRelease(version: string, skip: boolean): void {
  if (skip) writeStored(KEY + 'skip', version);
  else {
    writeStored(KEY + 'skip', '');
    writeStored(KEY + 'later', { version, until: Date.now() + INTERVAL });
  }
}

async function downloadManifest(): Promise<Release> {
  const github = PROJECT_REPO_URL + '/releases/latest/download/update.json';
  const cdn = PROJECT_REPO_URL.replace('https://github.com/', 'https://cdn.jsdelivr.net/gh/') + '/builds/update.json';
  const preferCdn = /jsdelivr|workers\.dev/.test(installUrl);
  for (const url of preferCdn ? [cdn, github] : [github, cdn]) {
    try {
      const response = await gmXmlhttpRequestWithRetries({
        method: 'GET', url, anonymous: true, retryLimit: 0, timeout: 8000,
        headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      });
      const text = response.responseText;
      if (typeof text !== 'string' || text.length > 64000) continue;
      const item = JSON.parse(text);
      if (valid(item)) return { version: item.version, notes: item.notes };
    } catch { /* fall back to the other host */ }
  }
  throw new Error('Update manifest unavailable');
}

let running: Promise<Release> | undefined;
export function checkUpdates(): Promise<Release> {
  if (running) return running;
  // Record attempts too, so a failed host is not retried on every page load.
  writeStored(KEY + 'attempt', Date.now());
  running = downloadManifest().then(item => {
    writeStored(KEY + 'release', item);
    return item;
  }).finally(() => { running = undefined; });
  return running;
}

let timer: number | undefined;
let notify: (() => void) | undefined;
const enabled = () => readStored('autoCheckUpdates', true);
function remaining(version?: string): number {
  const notice = version ? readStored<{ version: string; at: number } | null>(KEY + 'notice', null) : null;
  const last = version ? (notice?.version === version ? notice.at : 0) : readStored(KEY + 'attempt', 0);
  const age = Date.now() - last;
  return last && age >= 0 && age < INTERVAL ? INTERVAL - age : 0;
}

function schedule(): void {
  window.clearTimeout(timer);
  if (!enabled() || document.hidden) return;
  const item = eligible();
  const delay = Math.min(remaining(), item ? reminderDelay(item) || remaining(item.version) : INTERVAL);
  timer = window.setTimeout(() => {
    if (window.requestIdleCallback) window.requestIdleCallback(background, { timeout: 30000 });
    else void background();
  }, Math.max(10000 + Math.random() * 5000, delay));
}

async function background(): Promise<void> {
  if (document.hidden || !enabled()) return;
  try {
    if (!remaining() && navigator.onLine !== false) await checkUpdates().catch(() => undefined);
    if (document.hidden || !enabled()) return;
    notify?.();
  } finally {
    if (navigator.onLine !== false) schedule();
  }
}

export function startUpdateChecks(refresh: (announce: boolean) => void): void {
  if (notify) return;
  notify = () => {
    const item = pendingRelease();
    const announce = !!item && !remaining(item.version);
    if (item && announce) markNotified(item.version);
    refresh(announce);
  };
  const start = () => {
    // Sync saved decisions across tabs without a request or polling on navigation.
    const sync = () => {
      if (!document.hidden) refresh(false);
      schedule();
    };
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('online', schedule);
    sync();
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}

export function updateSchedule(): void {
  if (document.readyState === 'complete') schedule();
}
