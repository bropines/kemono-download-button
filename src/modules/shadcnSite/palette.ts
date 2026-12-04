// The skin's look: theme (four colours), accent, surface contrast, corners and a backdrop behind the page, as one
// generated sheet of kit tokens.
//
// Themes are the kit's presets (pinus-ui-kit, from BetterFanbox) plus the skin's first base tones, which keep their
// hand-tuned greys, and a custom one from four colours. The tokens go on <html> for the site, and on .kdl-scope /
// .kdl-tokens / #kdl-root so the script's own kit UI (light-DOM widgets and the shadow root, whose :host defaults
// lose to an outer rule) follows the same palette. Explicitly light kit scopes are left alone. On <html> each token
// still falls back through its restyle variable, and restyle writes the kit tokens with the same specificity in a
// later sheet, so user themes keep winning.

import {
  ACCENTS as KIT_ACCENTS,
  PRESETS,
  backdropLayers,
  isDarkPalette,
  kitIconTokens,
  kitThemeTokens,
  mixHex,
  normalizeHex,
  readableOn,
  type BackdropKind,
  type PaletteBase,
} from '../../ui/kit';
import { THEME_VARS } from '../restyle/vars';

export interface Theme extends PaletteBase {
  label: string;
  /** Monochrome themes: the accent is the text colour */
  mono?: boolean;
  /** Hand-tuned greys (the first base tones); derived from the four colours otherwise */
  secondary?: string;
  border?: string;
  muted?: string;
}

const legacy = (label: string, bg: string, surface: string, secondary: string, border: string, text: string, muted: string): Theme => ({
  label, bg, surface, text, accent: text, mono: true, secondary, border, muted,
});

/** The skin's first base tones: monochrome, as they always were */
const LEGACY: Record<string, Theme> = {
  zinc: legacy('Zinc (shadcn default)', '#09090b', '#18181b', '#27272a', '#27272a', '#fafafa', '#a1a1aa'),
  black: legacy('Black (OLED)', '#000000', '#0c0c0d', '#1c1c1e', '#222225', '#fafafa', '#a1a1aa'),
  neutral: legacy('Neutral grey', '#0a0a0a', '#171717', '#262626', '#262626', '#fafafa', '#a3a3a3'),
  slate: legacy('Slate', '#020617', '#0f172a', '#1e293b', '#1e293b', '#f8fafc', '#94a3b8'),
  stone: legacy('Stone', '#0c0a09', '#1c1917', '#292524', '#292524', '#fafaf9', '#a8a29e'),
  dim: legacy('Dim (soft)', '#1c1c22', '#25252c', '#31313a', '#36363f', '#f4f4f5', '#a1a1aa'),
};

// The kit's 'dim' (dim blue) would clash with the legacy 'dim'
const presetId = (id: string) => (id === 'dim' ? 'dimblue' : id);

const scheme = (label: string, bg: string, surface: string, text: string, accent: string): Theme => ({ label, bg, surface, text, accent });

/** Well-known editor and terminal schemes: dark, but greyish or tinted rather than black. Colours from their
 *  published palettes (background, the next panel shade, foreground, the signature accent) */
const SOFT_DARK: Record<string, Theme> = {
  dracula: scheme('Dracula', '#282a36', '#343746', '#f8f8f2', '#bd93f9'),
  onedark: scheme('One Dark', '#282c34', '#31363f', '#abb2bf', '#61afef'),
  tokyostorm: scheme('Tokyo Night Storm', '#24283b', '#2f344d', '#c0caf5', '#7aa2f7'),
  mocha: scheme('Catppuccin Mocha', '#1e1e2e', '#2a2b3c', '#cdd6f4', '#cba6f7'),
  macchiato: scheme('Catppuccin Macchiato', '#24273a', '#2f3247', '#cad3f5', '#8aadf4'),
  frappe: scheme('Catppuccin Frappé', '#303446', '#3b3f54', '#c6d0f5', '#ca9ee6'),
  gruvbox: scheme('Gruvbox', '#282828', '#32302f', '#ebdbb2', '#fabd2f'),
  solarized: scheme('Solarized Dark', '#002b36', '#073642', '#93a1a1', '#268bd2'),
  everforest: scheme('Everforest', '#2d353b', '#343f44', '#d3c6aa', '#a7c080'),
  rosepine: scheme('Rosé Pine Moon', '#232136', '#2a273f', '#e0def4', '#c4a7e7'),
  kanagawa: scheme('Kanagawa', '#1f1f28', '#2a2a37', '#dcd7ba', '#7e9cd8'),
  ayumirage: scheme('Ayu Mirage', '#1f2430', '#272d38', '#cccac2', '#ffcc66'),
  githubdimmed: scheme('GitHub Dimmed', '#22272e', '#2d333b', '#adbac7', '#539bf5'),
  palenight: scheme('Palenight', '#292d3e', '#32364a', '#a6accd', '#82aaff'),
  monokai: scheme('Monokai Pro', '#2d2a2e', '#363337', '#fcfcfa', '#ffd866'),
};

export const THEMES: Record<string, Theme> = {
  ...LEGACY,
  ...Object.fromEntries(PRESETS.map((p) => [presetId(p.id), { label: p.label, bg: p.bg, surface: p.surface, text: p.text, accent: p.accent }])),
  ...SOFT_DARK,
};
export const CUSTOM = 'custom';

/** Accents: the theme's own, monochrome, named colours and a custom one */
export const ACCENT_COLOURS: Record<string, string> = {
  blue: KIT_ACCENTS.blue,
  cyan: KIT_ACCENTS.cyan,
  violet: KIT_ACCENTS.violet,
  pink: KIT_ACCENTS.pink,
  rose: '#f43f5e',
  red: KIT_ACCENTS.red,
  orange: KIT_ACCENTS.orange,
  amber: '#f59e0b',
  yellow: KIT_ACCENTS.yellow,
  green: KIT_ACCENTS.green,
};

/** How far cards and panels sit from the page: [card share of the surface colour, panels on] */
export const SURFACES: Record<string, { card: number; panels: boolean }> = {
  flat: { card: 0, panels: false },
  subtle: { card: 55, panels: true },
  strong: { card: 100, panels: true },
};

export const RADII: Record<string, string> = { sharp: '2px', small: '5px', default: '8px', round: '12px', soft: '16px' };

export const BACKDROPS: BackdropKind[] = ['none', 'aurora', 'sunset', 'ocean', 'nebula', 'dots', 'grid', 'image'];

export interface PaletteOptions {
  base: string;
  customBg: string;
  customSurface: string;
  customText: string;
  customAccent: string;
  accent: string;
  accentCustom: string;
  surfaces: string;
  radius: string;
  backdrop: string;
  backdropImage: string;
  backdropDim: number;
  glass: number;
}

export const PALETTE_DEFAULTS: PaletteOptions = {
  base: 'zinc',
  customBg: '#101014',
  customSurface: '#1a1a20',
  customText: '#ececf1',
  customAccent: '#6366f1',
  accent: 'theme',
  accentCustom: '#6366f1',
  surfaces: 'subtle',
  radius: 'default',
  backdrop: 'none',
  backdropImage: '',
  backdropDim: 45,
  glass: 80,
};
export const PALETTE_KEYS = Object.keys(PALETTE_DEFAULTS) as Array<keyof PaletteOptions>;

export function isHexColour(value: string): boolean {
  return !!normalizeHex(String(value || ''));
}

const hex = (value: string, fallback: string) => normalizeHex(String(value || '')) ?? fallback;

/** The chosen theme's four colours (and greys) */
export function resolveTheme(options: Pick<PaletteOptions, 'base' | 'customBg' | 'customSurface' | 'customText' | 'customAccent'>): Theme {
  if (options.base === CUSTOM) {
    const d = PALETTE_DEFAULTS;
    return {
      label: 'Custom',
      bg: hex(options.customBg, d.customBg),
      surface: hex(options.customSurface, d.customSurface),
      text: hex(options.customText, d.customText),
      accent: hex(options.customAccent, d.customAccent),
    };
  }
  return THEMES[options.base] || THEMES.zinc;
}

/** The accent colour, or null for monochrome */
export function resolveAccent(theme: Theme, options: Pick<PaletteOptions, 'accent' | 'accentCustom'>): string | null {
  if (options.accent === 'theme') return theme.mono ? null : theme.accent;
  if (options.accent === 'zinc') return null;
  if (options.accent === CUSTOM) return normalizeHex(options.accentCustom) ?? null;
  return ACCENT_COLOURS[options.accent] ?? (theme.mono ? null : theme.accent);
}

const mix = (a: string, b: string, aShare: number): string =>
  aShare >= 100 ? a : aShare <= 0 ? b : `color-mix(in srgb, ${a} ${aShare}%, ${b})`;

/** The skin is over a backdrop: the page goes transparent and surfaces may let it through */
export const hasBackdrop = (options: Pick<PaletteOptions, 'backdrop' | 'backdropImage'>) =>
  options.backdrop !== 'none' && BACKDROPS.includes(options.backdrop as BackdropKind) && (options.backdrop !== 'image' || !!options.backdropImage.trim());

/** Kit token values (and the skin's own --kdl-sidebar / --kdl-panel-*) for the options */
export function paletteTokens(options: PaletteOptions): Record<string, string> {
  const theme = resolveTheme(options);
  const dark = isDarkPalette(theme);
  const surface = SURFACES[options.surfaces] || SURFACES.subtle;
  const secondary = theme.secondary ?? mixHex(theme.surface, theme.text, dark ? 0.1 : 0.07);
  const baseBorder = theme.border ?? mixHex(theme.surface, theme.text, dark ? 0.16 : 0.13);
  const muted = theme.muted ?? mixHex(theme.text, theme.bg, 0.38);
  const accent = resolveAccent(theme, options);
  const primary = accent ?? theme.text;
  const onPrimary = accent ? readableOn(accent) : theme.surface;
  const card = mix(theme.surface, theme.bg, surface.card);
  const border = surface.card >= 100 ? mix(theme.text, baseBorder, 7) : baseBorder;
  // Over a backdrop, cards and panels let it through (glass), down to 30% opaque
  const backdrop = hasBackdrop(options);
  const opacity = Math.min(100, Math.max(30, Number(options.glass) || 100));
  const glass = (value: string) => (backdrop && opacity < 100 ? `color-mix(in srgb, ${value} ${opacity}%, transparent)` : value);
  const tokens: Record<string, string> = {
    ...kitThemeTokens(dark ? 'dark' : 'light'),
    '--kdl-background': theme.bg,
    '--kdl-foreground': theme.text,
    '--kdl-card': glass(card),
    '--kdl-card-foreground': theme.text,
    '--kdl-popover': surface.card ? card : mix(theme.surface, theme.bg, 55),
    '--kdl-popover-foreground': theme.text,
    '--kdl-primary': primary,
    '--kdl-primary-foreground': onPrimary,
    '--kdl-secondary': secondary,
    '--kdl-secondary-foreground': theme.text,
    '--kdl-muted': secondary,
    '--kdl-muted-foreground': muted,
    // Hover surfaces pick up a hint of a coloured accent
    '--kdl-accent': accent ? mix(primary, secondary, 14) : secondary,
    '--kdl-accent-foreground': theme.text,
    '--kdl-border': border,
    '--kdl-input': border,
    '--kdl-ring': accent ? primary : mix(muted, theme.text, 60),
    // Links inside text: the accent, or a soft blue on monochrome (white links read as plain text)
    '--kdl-link': accent ? mix(primary, theme.text, 75) : dark ? '#7cb4ff' : '#0a66c2',
    ...kitIconTokens(onPrimary, muted),
    '--kdl-sidebar': glass(surface.panels ? card : mix(secondary, theme.bg, 30)),
    '--kdl-panel-bg': surface.panels ? glass(card) : 'transparent',
    '--kdl-panel-border': surface.panels ? border : 'transparent',
    '--kdl-panel-pad': surface.panels ? '16px' : '0px',
  };
  const radius = RADII[options.radius];
  if (radius && options.radius !== 'default') tokens['--kdl-radius'] = radius;
  delete tokens.colorScheme;
  return tokens;
}

const LIGHT = ':where(:not([data-theme="light"], .kdl-theme-light))';

/** The backdrop rules: a fixed layer behind the page, the page itself transparent */
function backdropSheet(options: PaletteOptions, theme: Theme, scope: string): string {
  if (!hasBackdrop(options)) return '';
  const kind = options.backdrop as BackdropKind;
  const layers = backdropLayers({ kind, image: options.backdropImage, dim: Number(options.backdropDim) || 0 }, 'kdl');
  if (!layers) return '';
  const vars = `--kdl-t-bg: ${theme.bg}; --kdl-t-text: ${theme.text}; --kdl-t-accent: ${resolveAccent(theme, options) ?? theme.text};`;
  return [
    `${scope} { ${vars} background-color: ${theme.bg}; }`,
    `${scope}::before { content: ""; position: fixed; inset: 0; z-index: -1; pointer-events: none; background: ${layers}; background-color: ${theme.bg}; }`,
    `${scope} body, ${scope} body:has(.site-section--home) { background-color: transparent; }`,
  ].join('\n');
}

/** The palette sheet; `scope` is the html compound the skin's rules use */
export function paletteCss(options: PaletteOptions, scope: string): string {
  const theme = resolveTheme(options);
  const tokens = paletteTokens(options);
  // Kit token -> the restyle variable that drives it (--kdl-background <- --kdl-site-bg)
  const driver = new Map<string, string>();
  THEME_VARS.forEach((def) => def.kit.forEach((token) => token !== def.name && driver.set(token, def.name)));
  const entries = Object.entries(tokens);
  const site = entries.map(([name, value]) => `${name}: ${driver.has(name) ? `var(${driver.get(name)}, ${value})` : value};`);
  const kit = entries.filter(([name]) => !name.startsWith('--kdl-panel') && name !== '--kdl-sidebar').map(([name, value]) => `${name}: ${value};`);
  const scheme = isDarkPalette(theme) ? 'dark' : 'light';
  return [
    `${scope} {\n  ${site.join('\n  ')}\n  color-scheme: ${scheme};\n}`,
    `${scope} .kdl-scope${LIGHT}, ${scope} .kdl-tokens${LIGHT}, ${scope} #kdl-root${LIGHT} {\n  ${kit.join('\n  ')}\n}`,
    backdropSheet(options, theme, scope),
    // The site's service icons (Patreon, Fanbox...) are white pictures: dark on a light theme
    scheme === 'light' ? `${scope} .user-header__profile-image > img { filter: invert(1) brightness(0.25); }` : '',
  ].filter(Boolean).join('\n');
}

/** Reads the options from module settings, with defaults for missing or wrong types */
export function readPaletteOptions(get: (key: string) => unknown): PaletteOptions {
  const out = { ...PALETTE_DEFAULTS } as Record<string, unknown>;
  for (const key of PALETTE_KEYS) {
    const value = get(key);
    if (value !== undefined && value !== null && typeof value === typeof PALETTE_DEFAULTS[key]) out[key] = value;
  }
  return out as unknown as PaletteOptions;
}
