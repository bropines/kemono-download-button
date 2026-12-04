// Theme previews for the Themes tab. The kit draws them (pageMock: a mini mock of the site in the theme's
// colours, radius and gaps, with a stylised version of each structural preset; peekButton: hold to see the
// real page with the theme while the dialog fades out). What is Kemono's stays here: which mock each
// preset gets, the page's current colours under a theme, the compiled theme and the translated names.

import { compileTheme } from '../../modules/restyle/apply';
import { scopeSelector } from '../../modules/restyle/scopeCss';
import type { Theme } from '../../modules/restyle/types';
import { pageMock, peekButton as kitPeekButton, type PageMockPage, type PageMockVariant } from '../kit';
import { t, tx, type UiKey } from '../../i18n';

export { stopPeek } from '../kit';

const PRESET_VARIANTS: Record<string, { page: PageMockPage; variant: PageMockVariant; caption: UiKey }> = {
  'builtin-dense-grid': { page: 'grid', variant: 'dense', caption: 'themes.preview.caption.denseGrid' },
  'builtin-clutter-off': { page: 'grid', variant: 'rail', caption: 'themes.preview.caption.clutterOff' },
  'builtin-compact-header': { page: 'grid', variant: 'compact-header', caption: 'themes.preview.caption.compactHeader' },
  'builtin-reader': { page: 'post', variant: 'reader', caption: 'themes.preview.caption.reader' },
  'builtin-compact-creator': { page: 'profile', variant: 'compact-profile', caption: 'themes.preview.caption.compactCreator' },
  'builtin-dim-viewed': { page: 'grid', variant: 'dim', caption: 'themes.preview.caption.dimViewed' },
};

const DEFAULTS = {
  bg: ['--kdl-background', '--colour1-primary'],
  surface: ['--kdl-card', '--colour1-secondary'],
  text: ['--kdl-foreground', '--colour0-primary'],
  muted: ['--kdl-muted-foreground', '--colour0-secondary'],
  accent: ['--kdl-primary', '--anchour-colour1-primary'],
};
const FALLBACK = { bg: '#1d1f21', surface: '#282a2e', text: '#f0f0f0', muted: '#a0a0a0', accent: '#99ddff' };

/** The page's current look, so a theme that sets only some variables previews over the real rest */
function pageDefaults(): typeof FALLBACK {
  const style = getComputedStyle(document.documentElement);
  const shadcn = /\bshadcn\b/.test(document.documentElement.getAttribute('data-kdl-ui') || '');
  const pick = (names: string[], fallback: string) => {
    for (const name of shadcn ? names : names.slice(1)) {
      const value = style.getPropertyValue(name).trim();
      if (value) return value;
    }
    return fallback;
  };
  return {
    bg: pick(DEFAULTS.bg, FALLBACK.bg),
    surface: pick(DEFAULTS.surface, FALLBACK.surface),
    text: pick(DEFAULTS.text, FALLBACK.text),
    muted: pick(DEFAULTS.muted, FALLBACK.muted),
    accent: pick(DEFAULTS.accent, FALLBACK.accent),
  };
}

function mockFor(theme: Theme): { page: PageMockPage; variant: PageMockVariant | null; caption?: string } {
  const preset = PRESET_VARIANTS[theme.id];
  if (preset) return { ...preset, caption: t(preset.caption) };
  const pages = theme.pages === 'any' ? [] : theme.pages;
  if (pages.length && pages.every((p) => p === 'post')) return { page: 'post', variant: null };
  if (pages.length && pages.every((p) => p === 'creator')) return { page: 'profile', variant: null };
  return { page: 'grid', variant: null };
}

/** Mini mock of the site in the theme's look; `theme.vars` drive the colours, radius and gaps */
export function themeThumbnail(theme: Theme): HTMLElement {
  const { page, variant, caption } = mockFor(theme);
  const base = pageDefaults();
  const v = theme.vars;
  return pageMock({
    page,
    variant,
    colors: {
      bg: v['--kdl-site-bg'] || base.bg,
      surface: v['--kdl-site-surface'] || base.surface,
      text: v['--kdl-site-text'] || base.text,
      // A theme that sets only the text colour gets muted lines in that colour (the kit's fallback)
      muted: v['--kdl-site-muted'] || (v['--kdl-site-text'] ? null : base.muted),
      accent: v['--kdl-site-accent'] || base.accent,
    },
    radius: v['--kdl-radius'],
    gap: v['--kdl-grid-gap'],
    font: v['--kdl-font'],
    ...(caption ? { caption } : {}),
  });
}

// ---- hold to preview -----------------------------------------------------------------------

const PEEK_STYLE_ID = 'kdl-peek-theme';

/** Built-in presets are translated (`themes.preset.<id>.name`); user themes keep their own name */
export function themeName(theme: Theme): string {
  return theme.origin === 'builtin' ? tx(`themes.preset.${theme.id}.name`, theme.name) : theme.name;
}

export function themeDescription(theme: Theme): string {
  return theme.origin === 'builtin' ? tx(`themes.preset.${theme.id}.description`, theme.description ?? '') : theme.description ?? '';
}

export function themeAppliesHere(theme: Theme): boolean {
  try {
    return document.documentElement.matches(scopeSelector(theme.sites, theme.pages));
  } catch {
    return false;
  }
}

/** Eye button: press and hold (mouse, touch, Space/Enter) to see the page with the theme */
export function peekButton(theme: Theme): HTMLButtonElement {
  return kitPeekButton({
    ariaLabel: t('themes.peek.label', { name: themeName(theme) }),
    title: t('themes.peek.title'),
    disabled: !themeAppliesHere(theme),
    disabledTitle: t('themes.peek.notHere'),
    hint: () => t('themes.peek.hint', { name: themeName(theme) }),
    onStart: () => {
      const style = document.createElement('style');
      style.id = PEEK_STYLE_ID;
      // Own id: never collides with the theme's live <style> or the compile cache entry of the real theme
      style.textContent = compileTheme({ ...theme, id: `peek-${theme.id}`, enabled: true });
      document.getElementById(PEEK_STYLE_ID)?.remove();
      (document.head || document.documentElement).appendChild(style);
    },
    onEnd: () => document.getElementById(PEEK_STYLE_ID)?.remove(),
  });
}
