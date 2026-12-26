import { kemonoApiAdapter } from './kemonoApi';
import { pawchiveApiAdapter } from './pawchiveApi';
import { IApiAdapter } from './types';

export function getApiAdapter(): IApiAdapter {
  const hostname = window.location.hostname;
  if (hostname.includes('pawchive')) {
    return pawchiveApiAdapter;
  }
  return kemonoApiAdapter;
}

let favoritesLoad: Promise<boolean> | null = null;

// One favorites request per page load: a failed (e.g. 401) fetch is not retried and does not re-toast
export function loadFavoritesOnce(): Promise<boolean> {
  if (!favoritesLoad) favoritesLoad = getApiAdapter().fetchUserFavorites().catch(() => false);
  return favoritesLoad;
}

export * from './types';
export * from './kemonoApi';
export * from './pawchiveApi';
