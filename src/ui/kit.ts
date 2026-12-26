// The UI kit comes from pinus-ui-kit (github.com/bropines/pinus-ui-kit), set up here for this script:
// the kdl prefix (the names user themes and the restyle layer select on), our icons and our strings.
// Everything imports the kit from this module, so the setup runs before anything is drawn.

import { configureKit, ensureKit as ensureKitWith, type EnsureKitOptions } from 'pinus-ui-kit';
import { icon, isIconName } from '../config/icons';
import { keepInHead } from '../core/page';
import { t } from '../i18n';

configureKit({
  prefix: 'kdl',
  // The kit draws its own few icons when we have none by that name
  icons: (name, className) => (isIconName(name) ? icon(name, className) : null),
  strings: {
    close: () => t('common.close'),
    dismiss: () => t('common.dismiss'),
    notifications: () => t('common.notifications'),
    viewer: () => t('kui.lightbox.label'),
    previous: () => t('kui.lightbox.previousImage'),
    next: () => t('kui.lightbox.nextImage'),
    imageFailed: () => t('kui.lightbox.loadFailed'),
  },
  container: () => document.body,
});

export * from 'pinus-ui-kit';

let mountedRoot: ShadowRoot | undefined;

/** Repeated setup between card insertions would measure the visual viewport
 * after every DOM write. The kit already tracks resize, scroll and fullscreen.
 * Let it reconnect the host if the site removes or replaces it. */
export function ensureKit(options: EnsureKitOptions = {}): ShadowRoot {
  const host = mountedRoot?.host;
  if (mountedRoot && host?.isConnected && document.getElementById('kdl-root') === host) return mountedRoot;
  mountedRoot = ensureKitWith({ onStyleElement: keepInHead, ...options });
  return mountedRoot;
}
