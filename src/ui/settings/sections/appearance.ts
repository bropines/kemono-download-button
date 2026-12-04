// The Appearance tab: a live mock-up of the site in the chosen look, then the skin's settings as tiles with samples
// (theme, accent, surfaces, corners, backdrop, layout). The settings are the shadcn skin module's own
// (modules/shadcnSite/settings.ts, marked `appearance`), so the module card, an import and this tab stay in step.

import { getModule, getModuleSetting, isModuleEnabled, setModuleEnabled } from '../../../core';
import type { SettingDef } from '../../../core/types';
import { hasBackdrop, paletteTokens, readPaletteOptions, resolveAccent, resolveTheme } from '../../../modules/shadcnSite/palette';
import { SHADCN_ID, SHADCN_SETTINGS } from '../../../modules/shadcnSite/settings';
import { readStored, writeStored } from '../../../state/gmStorage';
import { el } from '../../../utils/dom';
import { css } from '../../../utils/cssBuilder';
import { addKitStyles, applyTokens, backdropLayers, badge, button, kitIcon, previewSlot, type BackdropKind } from '../../kit';
import type { IconName } from '../../../config/icons';
import { notifySaved, section, syncedSwitch, whileConnected } from '../controls';
import { registerSettingsSection } from '../registry';
import { moduleSettingRows } from './modules';
import { GRID_MAX, GRID_MIN, gridSizeField } from './interface';
import { openSettings } from '../dialog';
import { t } from '../../../i18n';

const GROUPS = [
  { id: 'colours', icon: 'palette', title: () => t('settings.appearance.colours') },
  { id: 'surface', icon: 'layout-grid', title: () => t('settings.appearance.surface') },
  { id: 'backdrop', icon: 'image', title: () => t('settings.appearance.backdrop') },
  { id: 'layout', icon: 'panel-left-open', title: () => t('settings.appearance.layout') },
] as const;

const PREVIEW_OPEN_KEY = 'settings.appearance.previewOpen';

// Settings whose tile samples are drawn from other settings (the chosen theme, the custom colours)
const LIVE_SAMPLES: Record<string, string[]> = {
  base: ['custom'],
  accent: ['theme', 'custom'],
  backdrop: ['none', 'aurora', 'sunset', 'ocean', 'nebula', 'dots', 'grid', 'image'],
};

const bar = (width: string, opacity = 0.6) => ({ height: '4px', width, borderRadius: '2px', background: 'currentColor', opacity });

const styles = css({
  '.kdl-ap': { display: 'flex', flexDirection: 'column', gap: '16px' },
  '.kdl-ap__preview': { position: 'sticky', top: '0', zIndex: 2, display: 'flex', flexDirection: 'column', gap: '8px', paddingBottom: '4px', background: 'var(--kdl-background)' },
  '.kdl-ap__preview-head': { display: 'flex', alignItems: 'center', gap: '8px', minHeight: '28px' },
  '.kdl-ap__preview-title': { flex: '1 1 auto', fontSize: '12px', fontWeight: 500, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--kdl-muted-foreground)' },
  '.kdl-ap__preview[data-collapsed] .kdl-ui-preview': { display: 'none' },
  '.kdl-ap__preview .kdl-ui-mock': { padding: '0', border: '0', background: 'none' },
  // The mock-up: a browser window with a small site inside, in the chosen tokens (set inline on .kdl-ap-window)
  '.kdl-ap-window': {
    overflow: 'hidden', borderRadius: '12px', border: '1px solid var(--kdl-border)', fontSize: '11px', lineHeight: 1.3,
    color: 'var(--kdl-foreground)', background: 'var(--kdl-background)', fontFamily: 'var(--kdl-font)',
    boxShadow: '0 1px 2px rgb(0 0 0 / 0.2), 0 12px 32px -12px rgb(0 0 0 / 0.45)',
  },
  '.kdl-ap-chrome': {
    display: 'flex', alignItems: 'center', gap: '10px', height: '24px', padding: '0 10px',
    background: 'color-mix(in srgb, var(--kdl-foreground) 6%, var(--kdl-background))', borderBottom: '1px solid var(--kdl-border)',
  },
  '.kdl-ap-chrome__dots': { display: 'flex', gap: '5px' },
  '.kdl-ap-chrome__dots i': { width: '8px', height: '8px', borderRadius: '50%', background: 'var(--kdl-muted-foreground)', opacity: 0.45 },
  '.kdl-ap-chrome__url': {
    flex: '0 1 240px', margin: '0 auto', height: '14px', borderRadius: '7px', display: 'flex', alignItems: 'center', gap: '5px', padding: '0 8px',
    background: 'color-mix(in srgb, var(--kdl-foreground) 8%, transparent)', color: 'var(--kdl-muted-foreground)',
  },
  '.kdl-ap-chrome__url .kdl-ui-icon': { width: '8px', height: '8px', flex: '0 0 auto' },
  '.kdl-ap-chrome__url b': bar('55%', 0.5),
  '.kdl-ap-site': { position: 'relative', display: 'flex', height: '236px', overflow: 'hidden', background: 'var(--kdl-background)' },
  '.kdl-ap-site__backdrop': { position: 'absolute', inset: '0', pointerEvents: 'none' },
  // Sidebar
  '.kdl-ap-side': {
    position: 'relative', zIndex: 1, flex: '0 0 104px', display: 'flex', flexDirection: 'column', gap: '2px', padding: '8px 6px',
    background: 'var(--kdl-sidebar, var(--kdl-card))', borderRight: '1px solid var(--kdl-border)', color: 'var(--kdl-muted-foreground)',
  },
  '.kdl-ap-site[data-sidebar="overlay"] .kdl-ap-side': { position: 'absolute', top: '0', bottom: '0', left: '0', zIndex: 3, boxShadow: '0 8px 24px rgb(0 0 0 / 0.35)' },
  '.kdl-ap-side__logo': { display: 'flex', alignItems: 'center', gap: '5px', padding: '2px 5px 8px', color: 'var(--kdl-foreground)', fontWeight: 600 },
  '.kdl-ap-side__logo i': { width: '12px', height: '12px', borderRadius: '4px', background: 'var(--kdl-primary)' },
  '.kdl-ap-side__logo b': bar('48px', 0.85),
  '.kdl-ap-side__label': { ...bar('34px', 0.4), height: '3px', margin: '8px 5px 4px' },
  '.kdl-ap-side__item': { display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 5px', borderRadius: 'calc(var(--kdl-radius) - 2px)' },
  '.kdl-ap-side__item .kdl-ui-icon': { width: '10px', height: '10px', flex: '0 0 auto' },
  '.kdl-ap-side__item b': { ...bar('100%', 0.55), flex: '1 1 auto' },
  '.kdl-ap-side__item[data-active]': { background: 'var(--kdl-accent)', color: 'var(--kdl-accent-foreground, var(--kdl-foreground))' },
  // Main column
  '.kdl-ap-main': { position: 'relative', zIndex: 1, flex: '1 1 auto', minWidth: '0', display: 'flex', flexDirection: 'column' },
  '.kdl-ap-head': {
    display: 'flex', alignItems: 'center', gap: '10px', height: '26px', flex: '0 0 auto', padding: '0 10px', borderBottom: '1px solid var(--kdl-border)',
    background: 'color-mix(in srgb, var(--kdl-background) 70%, transparent)',
  },
  '.kdl-ap-site[data-halign="center"] .kdl-ap-head__links': { margin: '0 auto' },
  '.kdl-ap-head__links': { display: 'flex', gap: '10px', alignItems: 'center' },
  '.kdl-ap-head__link': { display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--kdl-muted-foreground)' },
  '.kdl-ap-head__link .kdl-ui-icon': { width: '10px', height: '10px' },
  '.kdl-ap-site[data-hlabels="icons"] .kdl-ap-head__link span, .kdl-ap-site[data-hlabels="text"] .kdl-ap-head__link .kdl-ui-icon': { display: 'none' },
  '.kdl-ap-body': { flex: '1 1 auto', minHeight: '0', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: '8px', margin: '0 auto', width: '100%', boxSizing: 'border-box' },
  '.kdl-ap-site[data-width="normal"] .kdl-ap-body': { maxWidth: '66%' },
  '.kdl-ap-site[data-width="wide"] .kdl-ap-body': { maxWidth: '86%' },
  // Creator header card
  '.kdl-ap-creator': {
    position: 'relative', flex: '0 0 auto', overflow: 'hidden', borderRadius: 'var(--kdl-radius)',
    background: 'var(--kdl-panel-bg, var(--kdl-card))', border: '1px solid var(--kdl-panel-border, var(--kdl-border))',
  },
  '.kdl-ap-creator__banner': { height: '30px', background: 'linear-gradient(120deg, color-mix(in srgb, var(--kdl-primary) 55%, var(--kdl-card)), color-mix(in srgb, #f97316 35%, var(--kdl-card)) 60%, color-mix(in srgb, #8b5cf6 40%, var(--kdl-card)))' },
  '.kdl-ap-creator__row': { display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '6px 8px 8px' },
  '.kdl-ap-creator__avatar': {
    flex: '0 0 auto', width: '36px', height: '36px', marginTop: '-22px', borderRadius: 'calc(var(--kdl-radius) + 2px)', border: '2px solid var(--kdl-card)',
    background: 'linear-gradient(135deg, #f472b6, #8b5cf6)',
  },
  '.kdl-ap-creator__info': { display: 'flex', flexDirection: 'column', gap: '5px', minWidth: '0', flex: '1 1 auto' },
  '.kdl-ap-creator__name': { display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, fontSize: '12px' },
  '.kdl-ap-creator__name b': { ...bar('70px', 0.9), height: '6px', borderRadius: '3px' },
  '.kdl-ap-creator__actions': { display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' },
  '.kdl-ap-creator .kdl-ui-btn': { height: '20px', padding: '0 7px', fontSize: '10px', gap: '4px' },
  '.kdl-ap-creator .kdl-ui-btn .kdl-ui-icon': { width: '10px', height: '10px' },
  '.kdl-ap-creator .kdl-ui-badge': { fontSize: '9px', padding: '0 5px', height: '15px' },
  '.kdl-ap-link': { color: 'var(--kdl-link, var(--kdl-primary))', textDecoration: 'underline', textUnderlineOffset: '2px', fontSize: '10px' },
  // Tabs
  '.kdl-ap-tabs': { display: 'flex', alignSelf: 'center', gap: '2px', padding: '2px', borderRadius: 'var(--kdl-radius)', background: 'var(--kdl-muted, var(--kdl-secondary))', color: 'var(--kdl-muted-foreground)' },
  '.kdl-ap-tabs span': { display: 'flex', alignItems: 'center', height: '16px', padding: '0 8px', borderRadius: 'calc(var(--kdl-radius) - 2px)' },
  '.kdl-ap-tabs span[data-active]': { background: 'var(--kdl-background)', color: 'var(--kdl-foreground)', fontWeight: 500, fontSize: '10px' },
  '.kdl-ap-tabs span b': bar('26px', 0.5),
  // Post cards
  '.kdl-ap-cards': { display: 'grid', gridTemplateColumns: 'repeat(var(--kdl-ap-cols, 4), minmax(0, 1fr))', gap: '6px', alignItems: 'start' },
  '.kdl-ap-card': { overflow: 'hidden', borderRadius: 'var(--kdl-radius)', background: 'var(--kdl-card)', border: '1px solid var(--kdl-border)' },
  '.kdl-ap-card__thumb': { aspectRatio: 'var(--kdl-ap-thumb, 1 / 1)' },
  '.kdl-ap-card__meta': { display: 'flex', flexDirection: 'column', gap: '3px', padding: '5px' },
  '.kdl-ap-card__meta b': { ...bar('85%', 0.8), background: 'var(--kdl-foreground)' },
  '.kdl-ap-card__meta i': { ...bar('50%', 0.7), height: '3px', background: 'var(--kdl-muted-foreground)' },
  '@media (max-width: 640px)': {
    '.kdl-ap__preview': { position: 'static' },
    '.kdl-ap-site': { height: '200px' },
    '.kdl-ap-side': { flexBasis: '64px' },
    '.kdl-ap-side__item b, .kdl-ap-side__logo b': { display: 'none' },
    '.kdl-ap-chrome__url': { flexBasis: '140px' },
  },
});

const THUMBS: Record<string, string> = { square: '1 / 1', portrait: '3 / 4', tall: '2 / 3', landscape: '4 / 3', wide: '16 / 9' };

// Placeholder thumbnails: soft gradients in the theme's colours, no pictures
const THUMB_TINTS = ['#f97316', '#8b5cf6', '#06b6d4', '#ec4899', '#22c55e', '#eab308'];

function mockSite(): HTMLElement {
  const get = (key: string) => getModuleSetting(SHADCN_ID, key);
  const options = readPaletteOptions(get);
  const theme = resolveTheme(options);
  const win = el('div', { className: 'kdl-ap-window' });
  // The skin's tokens, inline: the mock shows the chosen look even under a user theme
  applyTokens(win, paletteTokens(options));
  const site = el('div', { className: 'kdl-ap-site' });
  site.dataset.width = String(get('width'));
  site.dataset.sidebar = String(get('sidebar'));
  site.dataset.hlabels = String(get('headerLabels'));
  site.dataset.halign = String(get('headerAlign'));
  site.style.setProperty('--kdl-ap-thumb', THUMBS[String(get('thumb'))] ?? '1 / 1');
  // Card size: bigger cards, fewer of them in a row (180px, the default, gives 4)
  const size = Math.max(GRID_MIN, Math.min(GRID_MAX, Number(getModuleSetting<number>('gridSize', 'size')) || 180));
  const cols = Math.max(2, Math.min(6, Math.round(720 / size)));
  site.style.setProperty('--kdl-ap-cols', String(cols));
  if (hasBackdrop(options)) {
    const layer = el('div', { className: 'kdl-ap-site__backdrop' });
    applyTokens(layer, { '--kdl-t-bg': theme.bg, '--kdl-t-text': theme.text, '--kdl-t-accent': resolveAccent(theme, options) ?? theme.text });
    const layers = backdropLayers({ kind: options.backdrop as BackdropKind, image: options.backdropImage, dim: options.backdropDim }, 'kdl');
    if (layers) layer.style.background = layers;
    site.append(layer);
  }
  const item = (icon: IconName, active = false) => el('div', { className: 'kdl-ap-side__item', dataset: active ? { active: '' } : {} }, [kitIcon(icon), el('b')]);
  const link = (icon: IconName, label: string) => el('span', { className: 'kdl-ap-head__link' }, [kitIcon(icon), el('span', { textContent: label })]);
  const cardEl = (i: number) => {
    const thumb = el('div', { className: 'kdl-ap-card__thumb' });
    thumb.style.background = `linear-gradient(135deg, color-mix(in srgb, ${THUMB_TINTS[i % THUMB_TINTS.length]} 45%, var(--kdl-card)), color-mix(in srgb, var(--kdl-primary) 25%, var(--kdl-card)))`;
    return el('div', { className: 'kdl-ap-card' }, [thumb, el('div', { className: 'kdl-ap-card__meta' }, [el('b'), el('i')])]);
  };
  site.append(
    el('div', { className: 'kdl-ap-side' }, [
      el('div', { className: 'kdl-ap-side__logo' }, [el('i'), el('b')]),
      el('div', { className: 'kdl-ap-side__label' }),
      item('search'), item('star', true), item('history'),
      el('div', { className: 'kdl-ap-side__label' }),
      item('image'), item('tag'), item('message-square'),
    ]),
    el('div', { className: 'kdl-ap-main' }, [
      el('div', { className: 'kdl-ap-head' }, [
        el('div', { className: 'kdl-ap-head__links' }, [link('search', t('settings.appearance.mock.search')), link('image', t('settings.appearance.mock.posts')), link('info', t('settings.appearance.mock.about'))]),
      ]),
      el('div', { className: 'kdl-ap-body' }, [
        el('div', { className: 'kdl-ap-creator' }, [
          el('div', { className: 'kdl-ap-creator__banner' }),
          el('div', { className: 'kdl-ap-creator__row' }, [
            el('div', { className: 'kdl-ap-creator__avatar' }),
            el('div', { className: 'kdl-ap-creator__info' }, [
              el('div', { className: 'kdl-ap-creator__name' }, [el('b'), badge({ text: 'Patreon', variant: 'secondary' })]),
              el('div', { className: 'kdl-ap-creator__actions' }, [
                button({ label: t('settings.appearance.mock.download'), icon: 'download', size: 'sm' }),
                button({ label: t('settings.appearance.mock.files'), icon: 'folder', variant: 'outline', size: 'sm' }),
                el('span', { className: 'kdl-ap-link', textContent: t('settings.appearance.mock.link') }),
              ]),
            ]),
          ]),
        ]),
        el('div', { className: 'kdl-ap-tabs' }, [el('span', { dataset: { active: '' }, textContent: t('settings.appearance.mock.posts') }), el('span', {}, [el('b')]), el('span', {}, [el('b')])]),
        el('div', { className: 'kdl-ap-cards' }, Array.from({ length: cols * 2 }, (_, i) => cardEl(i))),
      ]),
    ])
  );
  win.append(
    el('div', { className: 'kdl-ap-chrome' }, [
      el('div', { className: 'kdl-ap-chrome__dots' }, [el('i'), el('i'), el('i')]),
      el('div', { className: 'kdl-ap-chrome__url' }, [kitIcon('lock'), el('b')]),
    ]),
    site
  );
  return win;
}

/** Redraws the samples of tiles that depend on other settings (backdrops in the new theme, the custom colours) */
function refreshSamples(root: HTMLElement): void {
  for (const [key, values] of Object.entries(LIVE_SAMPLES)) {
    const def = SHADCN_SETTINGS.find((d) => d.key === key);
    for (const value of values) {
      const option = def?.options?.find((o) => o.value === value);
      const sample = root.querySelector(`[data-setting="${SHADCN_ID}.${key}"] .kdl-ui-tile[data-value="${value}"] .kdl-ui-tile__sample`);
      const fresh = option?.preview?.();
      if (sample && fresh) sample.replaceChildren(fresh);
    }
  }
}

/** The mock-up under a heading with a hide / show button; hidden, it is not redrawn at all */
function previewBlock(): { element: HTMLElement; refresh: () => void } {
  let open = readStored<boolean>(PREVIEW_OPEN_KEY, true) !== false;
  const slot = previewSlot({ caption: false, render: () => (open ? mockSite() : undefined) });
  const element = el('div', { className: 'kdl-ap__preview' });
  const toggle = el('div');
  const sync = () => {
    element.toggleAttribute('data-collapsed', !open);
    toggle.replaceChildren(button({
      label: open ? t('settings.appearance.hidePreview') : t('settings.appearance.showPreview'),
      icon: open ? 'chevron-up' : 'chevron-down',
      variant: 'ghost',
      size: 'sm',
      onClick: () => {
        open = !open;
        writeStored(PREVIEW_OPEN_KEY, open);
        sync();
        if (open) slot.flush();
      },
    }));
  };
  sync();
  element.append(el('div', { className: 'kdl-ap__preview-head' }, [el('span', { className: 'kdl-ap__preview-title', textContent: t('settings.appearance.preview') }), toggle]), slot.element);
  return { element, refresh: () => open && slot.refresh() };
}

function render(container: HTMLElement): void {
  addKitStyles('kdl-appearance', styles);
  const mod = getModule(SHADCN_ID);
  const root = el('div', { className: 'kdl-ap' });
  const skin = syncedSwitch({
    id: 'kdl-redesign-toggle',
    label: t('settings.interface.redesign'),
    description: t('settings.appearance.skinDescription'),
    checked: isModuleEnabled(SHADCN_ID),
    onChange: (checked) => {
      setModuleEnabled(SHADCN_ID, checked);
      notifySaved();
    },
  }, SHADCN_ID);
  const preview = previewBlock();
  root.append(section(t('settings.appearance.skin'), [skin], { icon: 'sparkles' }), preview.element);
  if (mod) {
    for (const group of GROUPS) {
      const defs = (mod.settings ?? []).filter((d: SettingDef) => d.appearance === group.id);
      if (!defs.length) continue;
      const rows = moduleSettingRows(mod, defs, 'appearance');
      if (group.id === 'layout') rows.push(gridSizeField());
      const card = section(group.title(), rows, { icon: group.icon });
      card.dataset.appearance = group.id;
      root.append(card);
    }
  }
  root.append(
    section(t('settings.appearance.own'), [
      el('p', { className: 'kdl-settings__note', textContent: t('settings.appearance.ownDescription') }),
      el('div', { className: 'kdl-settings__row' }, [
        button({ label: t('settings.appearance.openThemes'), icon: 'paintbrush', variant: 'outline', size: 'sm', onClick: () => void openSettings('themes') }),
      ]),
    ], { icon: 'paintbrush' })
  );
  container.append(root);
  whileConnected(root, (event) => {
    if (event.type !== 'setting') return;
    if (event.id === 'gridSize') return preview.refresh();
    if (event.id !== SHADCN_ID) return;
    preview.refresh();
    refreshSamples(root);
  });
}

registerSettingsSection({
  id: 'appearance',
  title: 'Appearance',
  icon: 'palette',
  order: 45,
  render,
});
