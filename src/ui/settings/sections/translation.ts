import {
  fallbackOrder,
  isFreeProvider,
  isProviderReady,
  OPENAI_COMPATIBLE_PRESETS,
  providerLabel,
  TRANSLATION_LANGUAGES,
  TRANSLATION_PROVIDERS,
  type TranslationProvider,
} from '../../../services/translators';
import { saveSetting, state } from '../../../state/store';
import { el } from '../../../utils/dom';
import { button, checkbox, field, select } from '../../kit';
import { notifySaved, section, settingSelect, settingSwitch, settingText, showWhen } from '../controls';
import { registerSettingsSection } from '../registry';
import { t } from '../../../i18n';

function openAiGroup(): HTMLElement {
  const baseUrl = settingText('openaiBaseUrl', t('settings.translation.baseUrl'), t('settings.translation.baseUrlDescription'), { placeholder: 'https://api.openai.com/v1' });
  const model = settingText('openaiModel', t('settings.translation.model'), undefined, { placeholder: 'gpt-4o-mini' });
  const preset = select({
    id: 'kdl-openai-preset',
    options: [{ value: '', label: t('settings.translation.presetPlaceholder') }, ...OPENAI_COMPATIBLE_PRESETS.map((p) => ({ value: p.id, label: p.name }))],
    onChange: async (id) => {
      const found = OPENAI_COMPATIBLE_PRESETS.find((p) => p.id === id);
      if (!found) return;
      baseUrl.querySelector('input')!.value = found.baseUrl;
      model.querySelector('input')!.value = found.model;
      await saveSetting('openaiBaseUrl', found.baseUrl);
      await saveSetting('openaiModel', found.model);
      notifySaved();
    },
  });
  return el('div', { id: 'kdl-openai-settings', className: 'kdl-settings__nested' }, [
    field({ label: t('settings.translation.preset'), description: t('settings.translation.presetDescription'), control: preset }),
    baseUrl,
    settingText('openaiApiKey', t('settings.translation.apiKey'), t('settings.translation.apiKeyDescription'), { type: 'password' }),
    model,
  ]);
}

/** The fallback providers: a tick to use one, arrows to change the order they are tried in */
function fallbackEditor(onChange: () => void): { node: HTMLElement; render: () => void } {
  const list = el('ol', { id: 'kdl-translation-fallbacks', className: 'kdl-settings__order' });
  const chosen = (): TranslationProvider[] => fallbackOrder(state.settings).filter((id) => id !== state.settings.translationProvider);

  const save = async (next: TranslationProvider[], focus: string): Promise<void> => {
    await saveSetting('translationFallbackOrder', next.join(','));
    notifySaved();
    onChange();
    // The rows were rebuilt: keep the keyboard where it was
    const target = list.querySelector<HTMLElement>(`${focus}:not(:disabled)`) ?? list.querySelector<HTMLElement>(focus.replace(/ .*/, ' input'));
    target?.focus();
  };

  const row = (id: TranslationProvider, order: TranslationProvider[]): HTMLElement => {
    const index = order.indexOf(id);
    const used = index >= 0;
    const label = providerLabel(id);
    const move = (by: number, dir: string): void => {
      const next = order.slice();
      next.splice(index, 1);
      next.splice(index + by, 0, id);
      void save(next, `[data-provider="${id}"] [data-move="${dir}"]`);
    };
    const arrow = (by: number, dir: 'up' | 'down'): HTMLElement => {
      const title = t(dir === 'up' ? 'settings.translation.fallbackUp' : 'settings.translation.fallbackDown', { provider: label });
      const node = button({
        icon: dir === 'up' ? 'chevron-up' : 'chevron-down', variant: 'ghost', size: 'icon', title, ariaLabel: title,
        disabled: !used || index + by < 0 || index + by >= order.length,
        onClick: () => move(by, dir),
      });
      node.dataset.move = dir;
      return node;
    };
    const tick = checkbox({
      checked: used,
      onChange: (on) => void save(on ? [...order, id] : order.filter((other) => other !== id), `[data-provider="${id}"] input`),
    });
    const name = el('label', { className: 'kdl-settings__order-label' }, [
      tick,
      el('span', { textContent: used ? `${index + 1}. ${label}` : label }),
      isProviderReady(id, state.settings) ? null : el('span', { className: 'kdl-settings__note', textContent: t('settings.translation.fallbackNotReady') }),
    ]);
    return el('li', { className: 'kdl-settings__order-row', dataset: { provider: id } }, [name, arrow(-1, 'up'), arrow(1, 'down')]);
  };

  const render = (): void => {
    const order = chosen();
    const rest = TRANSLATION_PROVIDERS.filter((id) => id !== state.settings.translationProvider && !order.includes(id));
    list.replaceChildren(...[...order, ...rest].map((id) => row(id, order)));
  };
  return {
    render,
    node: el('div', { className: 'kdl-settings__nested' }, [
      el('p', { className: 'kdl-settings__note', textContent: t('settings.translation.fallbackNote') }),
      list,
    ]),
  };
}

registerSettingsSection({
  id: 'translation',
  title: 'Translation',
  icon: 'languages',
  order: 30,
  render(container) {
    const freeNote = el('p', {
      id: 'kdl-free-translator-note',
      className: 'kdl-settings__note',
      textContent: t('settings.translation.freeNote'),
    });
    const openai = openAiGroup();
    const gemini = el('div', { id: 'kdl-gemini-settings', className: 'kdl-settings__nested' }, [
      settingText('geminiApiKey', t('settings.translation.geminiKey'), undefined, { type: 'password' }),
      settingText('translationModelName', t('settings.translation.model'), undefined, { placeholder: 'gemini-2.5-flash' }),
    ]);
    const deepl = el('div', { id: 'kdl-deepl-settings', className: 'kdl-settings__nested' }, [
      settingText('deeplApiKey', t('settings.translation.deeplKey'), undefined, { type: 'password' }),
      settingSelect('deeplApiTier', t('settings.translation.deeplTier'), undefined, [
        { value: 'free', label: t('settings.translation.tierFree') },
        { value: 'pro', label: 'Pro' },
      ]),
    ]);
    const fallbacks = fallbackEditor(() => sync());
    const fallbackSwitch = settingSwitch(
      'translationFallback',
      t('settings.translation.fallback'),
      t('settings.translation.fallbackDescription'),
      () => sync()
    );
    function sync(): void {
      const { translationProvider: provider, translationFallback } = state.settings;
      const on = provider !== 'none' && translationFallback;
      const uses = (id: TranslationProvider): boolean => provider === id || (on && fallbackOrder(state.settings).includes(id));
      showWhen(freeNote, isFreeProvider(provider));
      showWhen(fallbackSwitch, provider !== 'none');
      showWhen(fallbacks.node, on);
      showWhen(openai, uses('openai'));
      showWhen(gemini, uses('gemini'));
      showWhen(deepl, uses('deepl'));
      fallbacks.render();
    }
    sync();

    const language = settingSelect(
      'translationLanguage',
      t('settings.translation.target'),
      t('settings.translation.targetDescription'),
      TRANSLATION_LANGUAGES.map(({ value, name }) => ({ value, label: name }))
    );
    // Older versions stored display names ("Russian"); options use lowercase values
    const languageSelect = language.querySelector('select')!;
    languageSelect.value = (state.settings.translationLanguage || 'auto').toLowerCase();
    if (!languageSelect.value) languageSelect.value = 'auto';

    container.append(
      section(t('settings.translation.providerSection'), [
        settingSelect('translationProvider', t('settings.translation.provider'), t('settings.translation.providerDescription'), [
          { value: 'none', label: t('settings.translation.providerNone') },
          ...TRANSLATION_PROVIDERS.map((value) => ({ value, label: providerLabel(value) })),
        ], () => sync()),
        language,
        freeNote,
        fallbackSwitch,
        fallbacks.node,
        openai,
        gemini,
        deepl,
      ], { icon: 'languages' })
    );
  },
});
