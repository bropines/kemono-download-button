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

/** The light-DOM kit sheet, kept first in <head> when the site rewrites it */
export function ensureKit(options: EnsureKitOptions = {}): ShadowRoot {
  return ensureKitWith({ onStyleElement: keepInHead, ...options });
}
