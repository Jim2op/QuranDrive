import { readJson, writeJson } from './json';
import { observable } from './observable';

const KEY = 'settings';

export interface Settings {
  /** Quran.com translation ids shown under each ayah, in the order chosen. Empty shows none. */
  readonly translationIds: readonly number[];
  /** Reciter chosen on the phone when starting from a surah. Falls back to the last one played. */
  readonly recitationId?: number;
  /** EveryAyah recited translation chosen for "Play translation". */
  readonly translationAudioId?: number;
}

/** Saheeh International on Quran.com. Only a default: users choose their own. */
const DEFAULT_TRANSLATION = 20;

export const settings = observable<Settings>({
  translationIds: [DEFAULT_TRANSLATION],
});

const loading = readJson<Settings>(KEY).then(saved => {
  if (saved) settings.set({ ...settings.get(), ...saved });
});

export const loadSettings = () => loading;

export async function updateSettings(change: Partial<Settings>) {
  await loading;
  settings.set({ ...settings.get(), ...change });
  await writeJson(KEY, settings.get());
}
