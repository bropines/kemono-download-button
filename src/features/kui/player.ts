// The kit's video player as this script uses it: settings in GM storage under kui.player.*, labels in the
// interface language. Shared by the post's video gallery and the player rows in Settings.
import type { PlayerLabels, PlayerStore } from '../../ui/kit';
import { readStored, writeStored } from '../../state/gmStorage';
import { t } from '../../i18n';

export const PLAYER_PREFIX = 'kui.';

export const playerStore: PlayerStore = {
  get: (key) => readStored<unknown>(key, undefined),
  set: (key, value) => writeStored(key, value),
};

const LABEL_KEYS = [
  'play', 'pause', 'mute', 'unmute', 'volume', 'seek', 'speed', 'normal', 'loop', 'captions', 'pip', 'fullscreen',
  'exitFullscreen', 'playlist', 'player', 'captionsOff', 'airplay', 'remaining', 'error', 'openFile', 'defaultSpeed', 'defaultVolume', 'autoplay', 'gestures', 'gesturesHint',
  'seekStep', 'rememberPosition', 'seconds', 'cast', 'quality', 'auto',
] as const satisfies ReadonlyArray<keyof PlayerLabels>;

export const playerLabels = Object.fromEntries(LABEL_KEYS.map((key) => [key, () => t(`kui.player.${key}`)])) as unknown as PlayerLabels;

// Before the kit player: loop was kui.video.loop, and Plyr kept volume, mute and speed in localStorage (kui_plyr)
const MIGRATED = 'kui.player.migrated';
export function migratePlayerSettings(): void {
  if (readStored(MIGRATED, false)) return;
  writeStored(MIGRATED, true);
  const loop = readStored<unknown>('kui.video.loop', undefined);
  if (typeof loop === 'boolean') writeStored(`${PLAYER_PREFIX}player.loop`, loop);
  try {
    const plyr = JSON.parse(localStorage.getItem('kui_plyr') || '{}') as { volume?: unknown; muted?: unknown; speed?: unknown };
    if (typeof plyr.volume === 'number' && plyr.volume >= 0 && plyr.volume <= 1) writeStored(`${PLAYER_PREFIX}player.volume`, plyr.volume);
    if (typeof plyr.muted === 'boolean') writeStored(`${PLAYER_PREFIX}player.muted`, plyr.muted);
    if (typeof plyr.speed === 'number' && plyr.speed > 0) writeStored(`${PLAYER_PREFIX}player.rate`, plyr.speed);
  } catch {
    /* nothing stored, or storage blocked */
  }
}
