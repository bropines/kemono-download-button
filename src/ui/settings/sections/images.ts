import { clearImageTranslationCache, notifyLensDisplayChanged } from '../../../services/lensImages';
import { el } from '../../../utils/dom';
import { button, playerSettings, setButtonLoading } from '../../kit';
import { migratePlayerSettings, PLAYER_PREFIX, playerLabels, playerStore } from '../../../features/kui/player';
import { showMessage } from '../../toast';
import { notifySaved, section, settingSwitch } from '../controls';
import { languageSelect } from '../languageSelect';
import { registerSettingsSection } from '../registry';
import { aiPackActions } from '../transfer';
import { imageTranslationPack } from '../../../state/aiPacks';
import { t } from '../../../i18n';

registerSettingsSection({
  id: 'images',
  title: 'Images',
  icon: 'image',
  order: 40,
  render(container) {
    migratePlayerSettings();
    const clear: HTMLButtonElement = button({
      id: 'kdl-clear-lens-cache-btn',
      label: t('settings.images.clearCache'),
      variant: 'outline',
      onClick: async () => {
        setButtonLoading(clear, true);
        try {
          const { entries } = await clearImageTranslationCache();
          showMessage(entries ? t('settings.images.forgot', { count: entries }) : t('settings.images.cleared'), 'success');
        } finally {
          setButtonLoading(clear, false);
        }
      },
    });
    container.append(
      section(t('settings.images.viewer'), [
        settingSwitch('viewerWheelPaging', t('settings.images.wheel'), t('settings.images.wheelHint')),
        settingSwitch('viewerDisableAnimations', t('settings.images.static'), t('settings.images.staticHint')),
      ], { icon: 'image' }),
      section(t('settings.images.section'), [
        settingSwitch(
          'showImageTranslateButton',
          t('settings.images.showButton'),
          t('settings.images.showButtonDescription')
        ),
        // Translations on screen are redrawn in the new language
        languageSelect('imageTranslateLanguage', t('settings.images.target'), t('settings.images.targetDescription'), notifyLensDisplayChanged),
        settingSwitch(
          'imageTranslatePersist',
          t('settings.images.persist'),
          t('settings.images.persistDescription')
        ),
        el('p', {
          className: 'kdl-settings__note',
          textContent: t('settings.images.note'),
        }),
        el('div', { className: 'kdl-settings__row' }, [clear]),
        aiPackActions(imageTranslationPack),
      ], { icon: 'image' }),
      // The same keys the post's player reads: a video opened afterwards starts with these
      section(t('kui.player.section'), [
        settingSwitch('replaceVideoPlayer', t('kui.player.replace'), t('kui.player.replaceDescription')),
        ...playerSettings({ store: playerStore, storePrefix: PLAYER_PREFIX, labels: playerLabels, onChange: notifySaved }),
      ], { icon: 'circle-play' })
    );
  },
});
