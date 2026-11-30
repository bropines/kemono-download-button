import { TRANSLATION_LANGUAGES } from '../../services/translators';
import { state } from '../../state/store';
import { settingSelect } from './controls';

/** Target language of a translation setting */
export function languageSelect(
  key: 'translationLanguage' | 'imageTranslateLanguage',
  label: string,
  description: string,
  onChange?: () => void
): HTMLDivElement {
  const row = settingSelect(key, label, description, TRANSLATION_LANGUAGES.map(({ value, name }) => ({ value, label: name })), onChange);
  // Older versions stored display names ("Russian"); options use lowercase values
  const control = row.querySelector('select')!;
  control.value = (state.settings[key] || 'auto').toLowerCase();
  if (!control.value) control.value = 'auto';
  return row;
}
