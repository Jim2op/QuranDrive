import { useEffect, useState } from 'react';
import {
  getTranslationAudio,
  getTranslations,
  getTranslationStations,
} from '../api/catalog';
import type {
  Recitation,
  Station,
  Translation,
  TranslationAudio,
} from '../api/types';
import { recitationFor } from '../player/playback';
import { settings } from '../storage/settings';
import { useObservable } from './hooks';

/** Loads a list once per screen. Undefined while loading, empty if it failed. */
function useList<T>(load: () => Promise<readonly T[]>) {
  const [list, setList] = useState<readonly T[]>();
  useEffect(() => {
    let live = true;
    load().then(
      found => live && setList(found),
      error => {
        console.warn(error);
        if (live) setList([]);
      },
    );
    return () => {
      live = false;
    };
  }, [load]);
  return list;
}

/**
 * What the Quran tab reads and plays with: the reciter, the translations under each ayah and the
 * recited translation. All three are edited together on the settings screen.
 */
export function useQuranChoices() {
  const { recitationId, translationIds, translationAudioId } =
    useObservable(settings);
  const translations = useList<Translation>(getTranslations);
  const audios = useList<TranslationAudio>(getTranslationAudio);
  const stations = useList<Station>(getTranslationStations);

  // With no reciter chosen yet, show the one Play would use.
  const [reciter, setReciter] = useState<Recitation>();
  useEffect(() => {
    let live = true;
    recitationFor(1, recitationId).then(
      found => live && setReciter(found),
      console.warn,
    );
    return () => {
      live = false;
    };
  }, [recitationId]);

  const shown = translationIds.flatMap(
    id => translations?.find(item => item.id === id) ?? [],
  );
  const audio =
    audios?.find(item => item.id === translationAudioId) ?? audios?.[0];

  return { reciter, translations, shown, audios, audio, stations };
}
