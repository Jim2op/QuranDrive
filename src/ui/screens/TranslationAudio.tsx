import React, { useCallback } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { useActiveTrack } from 'react-native-track-player';
import { getTranslationAudioById } from '../../api/catalog';
import type { TranslationAudio as Audio } from '../../api/types';
import {
  activeTranslationDownload,
  cancelTranslationDownloads,
  deleteTranslationDownload,
  downloadTranslation,
  translationDownloads,
} from '../../offline/translationDownloads';
import { isTranslationTrack, playTranslation } from '../../player/playback';
import { settings, updateSettings } from '../../storage/settings';
import { attempt, Button, Header, Loading, Row } from '../components';
import { useLoad, useObservable } from '../hooks';
import { useCatalog } from '../navigation';

/** One recited translation: play any surah, and download surahs for offline listening. */
export function TranslationAudio(props: { audioId: number }) {
  const load = useCallback(
    () => getTranslationAudioById(props.audioId),
    [props.audioId],
  );
  const { data: audio, failed, reload } = useLoad(load);
  if (!audio)
    return (
      <>
        <Header title="Translation audio" />
        <Loading what="this translation" failed={failed} onRetry={reload} />
      </>
    );
  return <Surahs audio={audio} />;
}

function Surahs({ audio }: { audio: Audio }) {
  const { chapters } = useCatalog();
  const saved = useObservable(translationDownloads)[audio.id] ?? [];
  const active = useObservable(activeTranslationDownload);
  const { translationAudioId } = useObservable(settings);
  const track = useActiveTrack();
  const playingSurah =
    isTranslationTrack(track) && track.translationAudioId === audio.id
      ? track.surahId
      : undefined;

  const downloadAction = (surahId: number) => {
    if (active?.audioId === audio.id && active.surahId === surahId)
      return `${Math.round((active.done / active.total) * 100)}%`;
    return saved.includes(surahId) ? '✓' : '↓';
  };

  return (
    <>
      <Header
        title={audio.name}
        subtitle={`${saved.length} of ${chapters.length} surahs downloaded`}
      />
      <View style={styles.buttons}>
        {translationAudioId !== audio.id && (
          <Button
            small
            label="Use for “Play translation”"
            onPress={() =>
              attempt(updateSettings({ translationAudioId: audio.id }))
            }
          />
        )}
        {active && (
          <Button
            small
            label={`Stop downloading (${active.remaining} left)`}
            onPress={cancelTranslationDownloads}
          />
        )}
        {!active && saved.length < chapters.length && (
          <Button
            small
            label="Download all"
            onPress={() =>
              attempt(
                downloadTranslation(
                  audio,
                  chapters.map(chapter => chapter.id),
                ),
              )
            }
          />
        )}
      </View>
      <FlatList
        data={chapters}
        keyExtractor={chapter => String(chapter.id)}
        renderItem={({ item: chapter }) => {
          const isSaved = saved.includes(chapter.id);
          return (
            <Row
              title={`${chapter.id}. ${chapter.name_simple}`}
              subtitle={
                chapter.id === playingSurah ? '● Playing' : chapter.name_arabic
              }
              highlighted={chapter.id === playingSurah}
              onPress={() => attempt(playTranslation(audio, chapter.id))}
              action={downloadAction(chapter.id)}
              actionLabel={isSaved ? 'Delete download' : 'Download'}
              onAction={() =>
                isSaved
                  ? confirmDelete(audio, chapter.id, chapter.name_simple)
                  : attempt(downloadTranslation(audio, [chapter.id]))
              }
            />
          );
        }}
      />
    </>
  );
}

export const confirmDelete = (audio: Audio, surahId: number, name: string) =>
  Alert.alert('Delete this download?', `${name} · ${audio.name}`, [
    { text: 'Keep', style: 'cancel' },
    {
      text: 'Delete',
      style: 'destructive',
      onPress: () => attempt(deleteTranslationDownload(audio.id, surahId)),
    },
  ]);

const styles = StyleSheet.create({
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
});
