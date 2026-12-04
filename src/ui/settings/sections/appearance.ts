// The Appearance tab: a live mock-up of the site in the chosen look, then the skin's settings as tiles with samples
// (theme, accent, surfaces, corners, backdrop, layout). The settings are the shadcn skin module's own
// (modules/shadcnSite/settings.ts, marked `appearance`), so the module card, an import and this tab stay in step.

import { getModule, getModuleSetting, isModuleEnabled, setModuleEnabled } from '../../../core';
import type { SettingDef } from '../../../core/types';
import { hasBackdrop, paletteTokens, readPaletteOptions, resolveAccent, resolveTheme } from '../../../modules/shadcnSite/palette';
import { SHADCN_ID, SHADCN_SETTINGS } from '../../../modules/shadcnSite/settings';
import { el } from '../../../utils/dom';
import { css } from '../../../utils/cssBuilder';
import { addKitStyles, applyTokens, backdropLayers, badge, button, kitIcon, previewSlot, type BackdropKind } from '../../kit';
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

// Settings whose tile samples are drawn from other settings (the chosen theme, the custom colours)
const LIVE_SAMPLES: Record<string, string[]> = {
  base: ['custom'],
  accent: ['theme', 'custom'],
  backdrop: ['none', 'aurora', 'sunset', 'ocean', 'nebula', 'dots', 'grid', 'image'],
};

const styles = css({
  '.kdl-ap': { display: 'flex', flexDirection: 'column', gap: '16px' },
  '.kdl-ap__preview': { position: 'sticky', top: '0', zIndex: 2, paddingBottom: '4px', background: 'var(--kdl-background)' },
  // The mock-up: a small site in the chosen tokens (set inline on .kdl-ap-site)
  '.kdl-ap-site': {
    position: 'relative', display: 'flex', height: '200px', overflow: 'hidden', fontSize: '11px',
    color: 'var(--kdl-foreground)', background: 'var(--kdl-background)', fontFamily: 'var(--kdl-font)',
  },
  '.kdl-ap-site__backdrop': { position: 'absolute', inset: '0', pointerEvents: 'none' },
  '.kdl-ap-side': {
    position: 'relative', zIndex: 1, flex: '0 0 92px', display: 'flex', flexDirection: 'column', gap: '4px', padding: '8px 6px',
    background: 'var(--kdl-sidebar, var(--kdl-card))', borderRight: '1px solid var(--kdl-border)',
  },
  '.kdl-ap-site[data-sidebar="overlay"] .kdl-ap-side': { position: 'absolute', top: '0', bottom: '0', left: '0', zIndex: 3, boxShadow: '0 8px 24px rgb(0 0 0 / 0.35)' },
  '.kdl-ap-side__logo': { height: '10px', width: '56px', borderRadius: '3px', background: 'var(--kdl-foreground)', opacity: 0.85, marginBottom: '6px' },
  '.kdl-ap-side__item': { display: 'flex', alignItems: 'center', gap: '5px', padding: '3px 5px', borderRadius: 'calc(var(--kdl-radius) - 2px)', color: 'var(--kdl-muted-foreground)' },
  '.kdl-ap-side__item i': { flex: '0 0 8px', height: '8px', borderRadius: '2px', background: 'currentColor', opacity: 0.7 },
  '.kdl-ap-side__item b': { flex: '1 1 auto', height: '4px', borderRadius: '2px', background: 'currentColor', opacity: 0.6 },
  '.kdl-ap-side__item[data-active]': { background: 'var(--kdl-accent)', color: 'var(--kdl-foreground)' },
  '.kdl-ap-main': { position: 'relative', zIndex: 1, flex: '1 1 auto', minWidth: '0', display: 'flex', flexDirection: 'column' },
  '.kdl-ap-head': {
    display: 'flex', alignItems: 'center', gap: '10px', height: '26px', padding: '0 10px', borderBottom: '1px solid var(--kdl-border)',
    background: 'color-mix(in srgb, var(--kdl-background) 70%, transparent)',
  },
  '.kdl-ap-site[data-halign="center"] .kdl-ap-head__links': { margin: '0 auto' },
  '.kdl-ap-head__links': { display: 'flex', gap: '10px', alignItems: 'center' },
  '.kdl-ap-head__link': { display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--kdl-muted-foreground)' },
  '.kdl-ap-head__link .kdl-ui-icon': { width: '10px', height: '10px' },
  '.kdl-ap-site[data-hlabels="icons"] .kdl-ap-head__link span, .kdl-ap-site[data-hlabels="text"] .kdl-ap-head__link .kdl-ui-icon': { display: 'none' },
  '.kdl-ap-body': { flex: '1 1 auto', minHeight: '0', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: '8px', margin: '0 auto', width: '100%', boxSizing: 'border-box' },
  '.kdl-ap-site[data-width="normal"] .kdl-ap-body': { maxWidth: '62%' },
  '.kdl-ap-site[data-width="wide"] .kdl-ap-body': { maxWidth: '84%' },
  '.kdl-ap-panel': { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', padding: 'var(--kdl-panel-pad, 8px)', borderRadius: 'var(--kdl-radius)', background: 'var(--kdl-panel-bg, var(--kdl-card))', border: '1px solid var(--kdl-panel-border, var(--kdl-border))' },
  '.kdl-ap-panel .kdl-ui-btn': { height: '22px', padding: '0 8px', fontSize: '11px' },
  '.kdl-ap-link': { color: 'var(--kdl-link, var(--kdl-primary))', textDecoration: 'underline', textUnderlineOffset: '2px' },
  '.kdl-ap-cards': { display: 'grid', gridTemplateColumns: 'repeat(var(--kdl-ap-cols, 4), minmax(0, 1fr))', gap: '6px', alignItems: 'start' },
  '.kdl-ap-card': { overflow: 'hidden', borderRadius: 'var(--kdl-radius)', background: 'var(--kdl-card)', border: '1px solid var(--kdl-border)' },
  '.kdl-ap-card__thumb': { aspectRatio: 'var(--kdl-ap-thumb, 1 / 1)' },
  '.kdl-ap-card__meta': { display: 'flex', flexDirection: 'column', gap: '3px', padding: '5px' },
  '.kdl-ap-card__meta b': { height: '4px', borderRadius: '2px', background: 'var(--kdl-foreground)', opacity: 0.75 },
  '.kdl-ap-card__meta i': { height: '3px', width: '60%', borderRadius: '2px', background: 'var(--kdl-muted-foreground)', opacity: 0.7 },
  '@media (max-width: 640px)': { '.kdl-ap__preview': { position: 'static' }, '.kdl-ap-site': { height: '170px' }, '.kdl-ap-side': { flexBasis: '64px' } },
  '.kdl-ap__off': { display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px', color: 'var(--kdl-muted-foreground)' },
});

const THUMBS: Record<string, string> = { square: '1 / 1', portrait: '3 / 4', tall: '2 / 3', landscape: '4 / 3', wide: '16 / 9' };

// Placeholder thumbnails: soft gradients in the theme's colours, no pictures
const THUMB_TINTS = ['#f97316', '#8b5cf6', '#06b6d4', '#ec4899'];

function mockSite(): HTMLElement {
  const get = (key: string) => getModuleSetting(SHADCN_ID, key);
  const options = readPaletteOptions(get);
  const theme = resolveTheme(options);
  const site = el('div', { className: 'kdl-ap-site' });
  // The skin's tokens, inline: the mock shows the chosen look even under a user theme
  applyTokens(site, paletteTokens(options));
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
  const item = (active = false) => el('div', { className: 'kdl-ap-side__item', dataset: active ? { active: '' } : {} }, [el('i'), el('b')]);
  const link = (icon: 'search' | 'image' | 'info', label: string) => el('span', { className: 'kdl-ap-head__link' }, [kitIcon(icon), el('span', { textContent: label })]);
  const cardEl = (i: number) => {
    const thumb = el('div', { className: 'kdl-ap-card__thumb' });
    thumb.style.background = `linear-gradient(135deg, color-mix(in srgb, ${THUMB_TINTS[i % 4]} 45%, var(--kdl-card)), color-mix(in srgb, var(--kdl-primary) 25%, var(--kdl-card)))`;
    return el('div', { className: 'kdl-ap-card' }, [thumb, el('div', { className: 'kdl-ap-card__meta' }, [el('b'), el('i')])]);
  };
  site.append(
    el('div', { className: 'kdl-ap-side' }, [el('div', { className: 'kdl-ap-side__logo' }), item(), item(true), item(), item(), item()]),
    el('div', { className: 'kdl-ap-main' }, [
      el('div', { className: 'kdl-ap-head' }, [
        el('div', { className: 'kdl-ap-head__links' }, [link('search', t('settings.appearance.mock.search')), link('image', t('settings.appearance.mock.posts')), link('info', t('settings.appearance.mock.about'))]),
      ]),
      el('div', { className: 'kdl-ap-body' }, [
        el('div', { className: 'kdl-ap-panel' }, [
          button({ label: t('settings.appearance.mock.download'), icon: 'download', size: 'sm' }),
          button({ label: t('settings.appearance.mock.files'), variant: 'outline', size: 'sm' }),
          badge({ text: 'Patreon', variant: 'secondary' }),
          el('span', { className: 'kdl-ap-link', textContent: t('settings.appearance.mock.link') }),
        ]),
        el('div', { className: 'kdl-ap-cards' }, Array.from({ length: cols * 2 }, (_, i) => cardEl(i))),
      ]),
    ])
  );
  return site;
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
  const preview = previewSlot({ caption: t('settings.appearance.preview'), render: () => mockSite() });
  preview.element.classList.add('kdl-ap__preview');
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
    if (event.id === 'gridSize') { preview.refresh(); return; }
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
