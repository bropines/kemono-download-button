// The skin's settings, drawn in the Appearance tab (settings/sections/appearance.ts) as tiles with samples: theme
// stripes, accent dots, corner squares, backdrops drawn in the current theme and small schematics of the layout.
// The samples read the current settings when the tiles are drawn, so the backdrops show the chosen theme.

import type { SettingDef, SettingEditor, SettingOption, SettingValue } from '../../core/types';
import { getModuleSetting } from '../../core/registry';
import { tx } from '../../i18n';
import { backdropSample, colorDot, colorPicker, cornerSample, paletteSwatch, schematic, setColorPickerValue, type Shape } from '../../ui/kit';
import { ACCENT_COLOURS, BACKDROPS, CUSTOM, PALETTE_DEFAULTS, RADII, readPaletteOptions, resolveAccent, resolveTheme, THEMES } from './palette';

export const SHADCN_ID = 'ui.shadcn';

const current = () => readPaletteOptions((key) => getModuleSetting(SHADCN_ID, key));
const is = (key: string, ...values: SettingValue[]) => (get: (key: string) => SettingValue) => values.includes(get(key));

/** A hex text setting edited with the kit's colour picker (themed, with an eyedropper and ready colours) */
const colourEditor = (key: string, label: string): SettingEditor => ({ value, save }) => {
  const control = colorPicker({
    value: String(value),
    ariaLabel: tx(`mod.${SHADCN_ID}.setting.${key}`, label),
    swatches: Object.values(ACCENT_COLOURS),
    onChange: (hex) => save(hex),
  });
  return { control, sync: (v) => setColorPickerValue(control, String(v)) };
};

// Small pictures of the layout on a 60x40 grid
const S = (shapes: Shape[], label?: string) => () => schematic(shapes, { label });
const frame: Shape = { kind: 'rect', x: 1, y: 1, w: 58, h: 38, r: 3, tone: 'dim' };
const bar: Shape = { kind: 'rect', x: 1, y: 1, w: 58, h: 6, r: 2, tone: 'soft' };

const cards = (tone: 'dim' | 'soft', sidebar: 'dim' | 'soft' | null, outline = false): Shape[] => [
  frame,
  ...(sidebar ? [{ kind: 'rect', x: 3, y: 3, w: 12, h: 34, r: 2, tone: sidebar } as Shape] : []),
  ...[0, 1, 2].flatMap((i) => {
    const card: Shape = { kind: 'rect', x: 18 + i * 13.5, y: 8, w: 11, h: 24, r: 2, tone };
    return outline ? [card, { ...card, tone: 'ink' } as Shape] : [card];
  }),
];

const column = (w: number): Shape[] => [
  frame,
  bar,
  { kind: 'rect', x: 30 - w / 2, y: 10, w, h: 26, r: 2, tone: 'soft' },
  { kind: 'line', x1: 32 - w / 2, y1: 16, x2: 28 + w / 2, y2: 16, tone: 'ink' },
  { kind: 'line', x1: 32 - w / 2, y1: 21, x2: 28 + w / 2, y2: 21, tone: 'ink' },
  { kind: 'line', x1: 32 - w / 2, y1: 26, x2: 18 + w / 2, y2: 26, tone: 'ink' },
];

const thumb = (w: number, h: number): Shape[] => [{ kind: 'rect', x: 30 - w / 2, y: 20 - h / 2, w, h, r: 2, tone: 'soft' }, { kind: 'rect', x: 30 - w / 2, y: 20 - h / 2, w, h, r: 2, tone: 'ink' }];

// The top bar: links as icons (squares), text (lines) or both
const headerLinks = (kind: 'both' | 'icons' | 'text' | 'auto', align: 'left' | 'center' = 'left'): Shape[] => {
  const shapes: Shape[] = [frame, { kind: 'rect', x: 1, y: 1, w: 58, h: 12, r: 2, tone: 'soft' }];
  const start = align === 'center' ? 13 : 5;
  for (let i = 0; i < 3; i++) {
    const x = start + i * 12;
    if (kind !== 'text') shapes.push({ kind: 'rect', x, y: 4.5, w: 5, h: 5, r: 1, tone: 'accent' });
    if (kind !== 'icons') shapes.push({ kind: 'line', x1: kind === 'text' ? x : x + 6.5, y1: 7, x2: x + 10, y2: 7, tone: 'ink' });
  }
  if (kind === 'auto') shapes.push({ kind: 'text', x: 50, y: 28, text: 'A', tone: 'ink' });
  return shapes;
};

const sidebar = (overlay: boolean): Shape[] => [
  frame,
  overlay
    ? { kind: 'rect', x: 4, y: 4, w: 52, h: 32, r: 2, tone: 'dim' }
    : { kind: 'rect', x: 20, y: 4, w: 36, h: 32, r: 2, tone: 'dim' },
  { kind: 'rect', x: 3, y: 3, w: 15, h: 34, r: 2, tone: 'soft' },
  { kind: 'rect', x: 3, y: 3, w: 15, h: 34, r: 2, tone: 'ink' },
];

const themeOptions = (): SettingOption[] => [
  ...Object.entries(THEMES).map(([value, theme]) => ({ value, label: theme.label, preview: () => paletteSwatch(theme) })),
  {
    value: CUSTOM,
    label: 'Custom colours',
    preview: () => paletteSwatch(resolveTheme({ ...current(), base: CUSTOM })),
    example: 'Pick the page, card, text and accent colours below; everything else is derived from them.',
  },
];

const ACCENT_NAMES: Record<string, string> = {
  blue: 'Blue', cyan: 'Cyan', violet: 'Violet', pink: 'Pink', rose: 'Rose', red: 'Red', orange: 'Orange', amber: 'Amber', yellow: 'Yellow', green: 'Green',
};

const accentOptions = (): SettingOption[] => [
  {
    value: 'theme',
    label: "Theme's own",
    preview: () => {
      const o = current();
      return colorDot(resolveAccent(resolveTheme(o), { accent: 'theme', accentCustom: o.accentCustom }) ?? 'linear-gradient(135deg, #fafafa 50%, #27272a 50%)');
    },
    example: 'The accent that comes with the theme; the first base tones are monochrome.',
  },
  { value: 'zinc', label: 'Monochrome', preview: () => colorDot('linear-gradient(135deg, #fafafa 50%, #27272a 50%)') },
  ...Object.entries(ACCENT_COLOURS).map(([value, hex]) => ({ value, label: ACCENT_NAMES[value] ?? value, preview: () => colorDot(hex) })),
  { value: CUSTOM, label: 'Custom', preview: () => colorDot(String(getModuleSetting(SHADCN_ID, 'accentCustom') || 'conic-gradient(#f43f5e, #f59e0b, #22c55e, #3b82f6, #8b5cf6, #f43f5e)')) },
];

const BACKDROP_NAMES: Record<string, string> = {
  none: 'None', aurora: 'Aurora', sunset: 'Sunset', ocean: 'Ocean', nebula: 'Nebula', dots: 'Dots', grid: 'Grid', image: 'Your picture',
};

const backdropOptions = (): SettingOption[] =>
  BACKDROPS.map((kind) => ({
    value: kind,
    label: BACKDROP_NAMES[kind],
    preview: () => {
      const o = current();
      const theme = resolveTheme(o);
      return backdropSample({ ...theme, accent: resolveAccent(theme, o) ?? theme.text }, { kind, image: o.backdropImage, dim: o.backdropDim });
    },
    example: kind === 'image' ? 'Paste a link to a picture below (https:// or a data: image).' : undefined,
  }));

const RADIUS_NAMES: Record<string, string> = { sharp: 'Sharp', small: 'Small', default: 'Default', round: 'Round', soft: 'Softer' };

export const SHADCN_SETTINGS: SettingDef[] = [
  // Colours
  { key: 'base', label: 'Theme', type: 'select', default: PALETTE_DEFAULTS.base, options: themeOptions(), appearance: 'colours', hint: 'The colours of the site and of the script\'s own panels.' },
  { key: 'customBg', label: 'Page', type: 'text', default: PALETTE_DEFAULTS.customBg, editor: colourEditor('customBg', 'Page'), visible: is('base', CUSTOM), appearance: 'colours' },
  { key: 'customSurface', label: 'Cards and panels', type: 'text', default: PALETTE_DEFAULTS.customSurface, editor: colourEditor('customSurface', 'Cards and panels'), visible: is('base', CUSTOM), appearance: 'colours' },
  { key: 'customText', label: 'Text', type: 'text', default: PALETTE_DEFAULTS.customText, editor: colourEditor('customText', 'Text'), visible: is('base', CUSTOM), appearance: 'colours' },
  { key: 'customAccent', label: 'Theme accent', type: 'text', default: PALETTE_DEFAULTS.customAccent, editor: colourEditor('customAccent', 'Theme accent'), visible: is('base', CUSTOM), appearance: 'colours' },
  { key: 'accent', label: 'Accent colour', type: 'select', default: PALETTE_DEFAULTS.accent, options: accentOptions(), appearance: 'colours', hint: 'Primary buttons, focus rings, selection and hover tints. The settings dialog and download panels follow too.' },
  { key: 'accentCustom', label: 'Custom accent', type: 'text', default: PALETTE_DEFAULTS.accentCustom, editor: colourEditor('accentCustom', 'Custom accent'), visible: is('accent', CUSTOM), appearance: 'colours' },
  // Surfaces and corners
  {
    key: 'surfaces', label: 'Surface contrast', type: 'select', default: PALETTE_DEFAULTS.surfaces, appearance: 'surface',
    hint: 'How far the sidebar, cards and page sections stand out from the background.',
    options: [
      { value: 'flat', label: 'Flat (borders only)', preview: S(cards('dim', null)) },
      { value: 'subtle', label: 'Subtle', preview: S(cards('soft', 'dim')) },
      { value: 'strong', label: 'Strong', preview: S(cards('soft', 'soft', true)) },
    ],
  },
  {
    key: 'radius', label: 'Corners', type: 'select', default: PALETTE_DEFAULTS.radius, appearance: 'surface',
    hint: 'Rounding of cards, buttons and fields, on the site and in the script\'s panels.',
    options: Object.entries(RADII).map(([value, px]) => ({ value, label: `${RADIUS_NAMES[value]} (${px})`, preview: () => cornerSample(px) })),
  },
  // Backdrop
  {
    key: 'backdrop', label: 'Backdrop', type: 'select', default: PALETTE_DEFAULTS.backdrop, options: backdropOptions(), appearance: 'backdrop',
    hint: 'A picture or a soft gradient behind every page; cards and panels can let it show through.',
  },
  { key: 'backdropImage', label: 'Picture link', type: 'text', default: '', visible: is('backdrop', 'image'), appearance: 'backdrop', hint: 'https:// or data:image link. It is loaded by your browser from that address.' },
  { key: 'backdropDim', label: 'Veil over the picture', type: 'number', default: PALETTE_DEFAULTS.backdropDim, min: 0, max: 90, unit: '%', visible: is('backdrop', 'image'), appearance: 'backdrop', hint: 'Fades the picture toward the page colour so text stays readable.' },
  { key: 'glass', label: 'Card opacity', type: 'number', default: PALETTE_DEFAULTS.glass, min: 30, max: 100, unit: '%', visible: (get) => get('backdrop') !== 'none', appearance: 'backdrop', hint: 'Below 100% the backdrop shows through cards, panels and the sidebar.' },
  // Layout
  {
    key: 'width', label: 'Page width', type: 'select', default: 'wide', appearance: 'layout', hint: 'How wide the post page and its text get on big screens.',
    options: [
      { value: 'normal', label: 'Normal (1100px)', preview: S(column(30)), example: 'Post text up to about 80 characters a line: easy to read.' },
      { value: 'wide', label: 'Wide (1600px)', preview: S(column(44)), example: 'More room for images; text lines up to about 120 characters.' },
      { value: 'full', label: 'Full width', preview: S(column(56)), example: 'The page and its text use the whole window.' },
    ],
  },
  {
    key: 'thumb', label: 'Card thumbnail shape', type: 'select', default: 'square', appearance: 'layout', hint: 'Aspect ratio of post card thumbnails; the image is cropped to fill it.',
    options: [
      { value: 'square', label: 'Square (1:1)', preview: S(thumb(30, 30)) },
      { value: 'portrait', label: 'Portrait (3:4)', preview: S(thumb(24, 32)) },
      { value: 'tall', label: 'Tall (2:3)', preview: S(thumb(22, 34)) },
      { value: 'landscape', label: 'Landscape (4:3)', preview: S(thumb(36, 27)) },
      { value: 'wide', label: 'Wide (16:9)', preview: S(thumb(44, 25)) },
    ],
  },
  { key: 'headerPinned', label: 'Pin the top bar', type: 'boolean', default: true, appearance: 'layout', hint: 'The top bar with the menu button stays visible while you scroll.' },
  {
    key: 'headerLabels', label: 'Top bar links', type: 'select', default: 'auto', appearance: 'layout',
    options: [
      { value: 'auto', label: 'Automatic', preview: S(headerLinks('auto')), example: 'Icon and text when there is room, icons only on narrow screens.' },
      { value: 'both', label: 'Icon and text', preview: S(headerLinks('both')) },
      { value: 'icons', label: 'Icons only', preview: S(headerLinks('icons')) },
      { value: 'text', label: 'Text only', preview: S(headerLinks('text')) },
    ],
  },
  {
    key: 'headerAlign', label: 'Top bar alignment', type: 'select', default: 'left', appearance: 'layout',
    options: [
      { value: 'left', label: 'Left', preview: S(headerLinks('both', 'left')) },
      { value: 'center', label: 'Centre', preview: S(headerLinks('both', 'center')) },
    ],
  },
  {
    key: 'sidebar', label: 'Sidebar on wide screens', type: 'select', default: 'push', appearance: 'layout',
    hint: 'Over the page: the sidebar starts closed, opens from the menu button and closes on a click outside it.',
    options: [
      { value: 'push', label: 'Pushes the page aside', preview: S(sidebar(false)) },
      { value: 'overlay', label: 'Opens over the page', preview: S(sidebar(true)) },
    ],
  },
];

