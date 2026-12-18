import React from 'react';
import { SectionList, Text } from 'react-native';
import { useActiveTrack } from 'react-native-track-player';
import { getTranslationAudio, getTranslationStations } from '../../api/catalog';
import type { Station, TranslationAudio } from '../../api/types';
import { isStationTrack, playStation } from '../../player/playback';
import { translationDownloads } from '../../offline/translationDownloads';
import { settings, updateSettings } from '../../storage/settings';
import {
  attempt,
  Header,
  Loading,
  Row,
  SectionHeading,
  styles,
} from '../components';
import { useLoad, useObservable } from '../hooks';
import { useNavigation } from '../navigation';

const loadBoth = async () => {
  const [audios, stations] = await Promise.all([
    getTranslationAudio().catch(error => {
      console.warn(error);
      return [] as readonly TranslationAudio[];
    }),
    getTranslationStations().catch(error => {
      console.warn(error);
      return [] as readonly Station[];
    }),
  ]);
  if (audios.length + stations.length === 0) throw new Error('Nothing loaded');
  return { audios, stations };
};

type Item =
  | { kind: 'audio'; audio: TranslationAudio }
  | { kind: 'station'; station: Station };

/**
 * Two kinds of translation audio:
 * - By surah, from EveryAyah: one file per ayah, so it can start at any surah. The one chosen here
 *   is what "Play translation" uses on a surah's screen.
 * - Live stations, from MP3Quran: continuous, so you join wherever they are.
 */
export function Stations() {
  const { data, failed, reload } = useLoad(loadBoth);
  const { translationAudioId } = useObservable(settings);
  const saved = useObservable(translationDownloads);
  const { push } = useNavigation();
  const track = useActiveTrack();
  const playingStation = isStationTrack(track) ? track.stationId : undefined;

  if (!data)
    return (
      <>
        <Header title="Translation audio" />
        <Loading what="translation audio" failed={failed} onRetry={reload} />
      </>
    );

  const chosen = translationAudioId ?? data.audios[0]?.id;
  const sections: { title: string; note: string; data: Item[] }[] = [
    {
      title: 'By surah · EveryAyah',
      note: 'Tap to choose the one "Play translation" uses. › for its surahs and downloads.',
      data: data.audios.map(audio => ({ kind: 'audio', audio })),
    },
    {
      title: 'Live stations · MP3Quran',
      note: 'Plays continuously: you join wherever it is.',
      data: data.stations.map(station => ({ kind: 'station', station })),
    },
  ].filter(section => section.data.length > 0) as never;

  return (
    <>
      <Header title="Translation audio" />
      <SectionList
        sections={sections}
        keyExtractor={item =>
          item.kind === 'audio' ? `a${item.audio.id}` : `s${item.station.id}`
        }
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <>
            <SectionHeading title={section.title} />
            <Text style={[styles.subtitle, { paddingHorizontal: 20 }]}>
              {section.note}
            </Text>
          </>
        )}
        renderItem={({ item }) => {
          if (item.kind === 'audio') {
            const on = item.audio.id === chosen;
            const count = saved[item.audio.id]?.length ?? 0;
            const notes = [
              on ? '✓ Chosen' : '',
              count
                ? `${count} ${count === 1 ? 'surah' : 'surahs'} downloaded`
                : '',
            ].filter(Boolean);
            return (
              <Row
                title={item.audio.name}
                subtitle={notes.join('  ·  ') || undefined}
                highlighted={on}
                onPress={() =>
                  attempt(updateSettings({ translationAudioId: item.audio.id }))
                }
                action="›"
                actionLabel={`Surahs and downloads for ${item.audio.name}`}
                onAction={() =>
                  push({ name: 'translationAudio', audioId: item.audio.id })
                }
              />
            );
          }
          const live = item.station.id === playingStation;
          return (
            <Row
              title={item.station.name}
              subtitle={live ? '● Playing' : 'Live'}
              highlighted={live}
              onPress={() => attempt(playStation(item.station))}
              action="▶"
              actionLabel={`Play ${item.station.name}`}
            />
          );
        }}
      />
    </>
  );
}
