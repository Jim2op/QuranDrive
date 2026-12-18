import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { useActiveTrack, useProgress } from 'react-native-track-player';
import {
  bismillahSource,
  getAyahTimings,
  getTranslationAudio,
  getTranslations,
  getVerses,
} from '../../api/catalog';
import { readableTranslation } from '../../api/parse';
import type {
  AyahTiming,
  Recitation,
  TranslationAudio,
  Verse,
} from '../../api/types';
import {
  isTranslationTrack,
  playAyah,
  playSurah,
  playTranslation,
  recitationFor,
} from '../../player/playback';
import {
  bookmarks,
  isBookmarked,
  toggleBookmark,
} from '../../storage/bookmarks';
import {
  activeTranslationDownload,
  downloadTranslation,
  translationDownloads,
} from '../../offline/translationDownloads';
import { settings } from '../../storage/settings';
import { confirmDelete } from './TranslationAudio';
import { attempt, Button, Loading, styles as shared } from '../components';
import { useObservable } from '../hooks';
import { useCatalog, useNavigation } from '../navigation';
import { colours } from '../theme';

/** A surah to read and listen to: reciter, Arabic text, chosen translations and bookmarks. */
export function Surah(props: { surahId: number; ayah?: number }) {
  const { surahId } = props;
  const { chapters } = useCatalog();
  const chapter = chapters[surahId - 1]!;
  const { push, back } = useNavigation();
  const {
    translationIds,
    recitationId: chosen,
    translationAudioId,
  } = useObservable(settings);
  const [audios, setAudios] = useState<readonly TranslationAudio[]>();
  useObservable(bookmarks);
  const savedTranslations = useObservable(translationDownloads);
  const translationJob = useObservable(activeTranslationDownload);

  const [recitation, setRecitation] = useState<Recitation>();
  const [timings, setTimings] = useState<readonly AyahTiming[]>();
  const [verses, setVerses] = useState<readonly Verse[]>();
  const [failed, setFailed] = useState(false);
  const [names, setNames] = useState<Record<number, string>>({});
  const list = useRef<FlatList<Verse>>(null);

  useEffect(() => {
    getTranslationAudio().then(setAudios, error => {
      console.warn(error);
      setAudios([]);
    });
  }, []);
  const audio =
    audios?.find(item => item.id === translationAudioId) ?? audios?.[0];
  // Whose Bismillah plays before ayah 1: undefined while checking, null when nobody recorded it.
  const [bismillah, setBismillah] = useState<TranslationAudio | null>();
  useEffect(() => {
    setBismillah(undefined);
    if (!audio || !chapter.bismillah_pre) return;
    let live = true;
    bismillahSource(audio, surahId).then(
      source => live && setBismillah(source ?? null),
      () => live && setBismillah(null),
    );
    return () => {
      live = false;
    };
  }, [audio, chapter.bismillah_pre, surahId]);
  const bismillahNote = () => {
    if (!audio || !chapter.bismillah_pre || bismillah === undefined)
      return undefined;
    if (bismillah === null)
      return 'No Bismillah recording for this surah: starts at ayah 1.';
    if (bismillah.id === audio.id) return 'Starts with the Bismillah.';
    return `This translator did not record the Bismillah, so it is read by ${bismillah.name}, then ayah 1 continues in this translation.`;
  };

  const isDownloadingHere = () =>
    translationJob?.audioId === audio?.id &&
    translationJob?.surahId === surahId;
  const translationDownloadLabel = () => {
    if (isDownloadingHere() && translationJob)
      return `Downloading ${translationJob.done}/${translationJob.total}`;
    return audio && savedTranslations[audio.id]?.includes(surahId)
      ? '✓ Downloaded'
      : '↓ Download';
  };

  useEffect(() => {
    let live = true;
    recitationFor(surahId).then(
      found => live && setRecitation(found),
      console.warn,
    );
    return () => {
      live = false;
    };
  }, [surahId, chosen]);

  useEffect(() => {
    let live = true;
    setTimings(undefined);
    if (recitation) {
      getAyahTimings(recitation.id, surahId).then(
        found => live && setTimings(found),
        () => undefined,
      );
    }
    return () => {
      live = false;
    };
  }, [recitation, surahId]);

  const loadVerses = useCallback(() => {
    let live = true;
    setFailed(false);
    setVerses(undefined);
    getVerses(surahId, translationIds).then(
      found => live && setVerses(found),
      error => {
        console.warn(error);
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [surahId, translationIds]);
  useEffect(loadVerses, [loadVerses]);

  useEffect(() => {
    getTranslations().then(
      all =>
        setNames(Object.fromEntries(all.map(item => [item.id, item.name]))),
      () => undefined,
    );
  }, []);

  // Opened from an ayah bookmark: scroll to it once the text is in.
  useEffect(() => {
    if (verses && props.ayah) {
      const index = props.ayah - 1;
      setTimeout(
        () => list.current?.scrollToIndex({ index, animated: false }),
        50,
      );
    }
  }, [verses, props.ayah]);

  const current = useCurrentAyah(surahId, recitation, timings);

  const playFromAyah = (ayah: number) =>
    attempt(
      playAyah(surahId, ayah, recitation?.id).then(exact => {
        if (!exact) {
          Alert.alert(
            'Playing from the start of the surah',
            'This reciter has no ayah timings, so playback cannot start at a particular ayah.',
          );
        }
      }),
    );

  const surahSaved = isBookmarked(surahId);
  const translationLabel =
    translationIds.length === 0
      ? 'Add a translation'
      : translationIds.map(id => names[id] ?? '…').join(', ');

  const header = (
    <View style={styles.top}>
      <Text style={shared.accent} onPress={back} accessibilityRole="button">
        ‹ Back
      </Text>
      <Text style={shared.heading}>
        {chapter.id}. {chapter.name_simple}
      </Text>
      <Text style={styles.arabicTitle}>{chapter.name_arabic}</Text>
      <Text style={shared.subtitle}>{chapter.verses_count} ayahs</Text>

      <View style={styles.card}>
        <Text style={shared.subtitle}>Reciter</Text>
        <Text style={shared.title}>{recitation?.reciterName ?? '…'}</Text>
        <Text style={shared.subtitle}>
          {recitation?.recitationName}
          {recitation && timings === undefined
            ? '  ·  no ayah timings, plays from the start'
            : ''}
        </Text>
        <View style={styles.buttons}>
          <Button
            primary
            label="▶ Play surah"
            onPress={() => attempt(playSurah(surahId, recitation?.id))}
          />
          <Button
            label="Change reciter"
            onPress={() => push({ name: 'pickReciter', surahId })}
          />
        </View>
      </View>

      {audios?.length !== 0 && (
        <View style={styles.card}>
          <Text style={shared.subtitle}>Translation audio</Text>
          <Text style={shared.title}>{audio?.name ?? '…'}</Text>
          {bismillahNote() && (
            <Text style={shared.subtitle}>{bismillahNote()}</Text>
          )}
          <View style={styles.buttons}>
            <Button
              label="▶ Play translation"
              onPress={() => audio && attempt(playTranslation(audio, surahId))}
            />
            {audio && (
              <Button
                label={translationDownloadLabel()}
                onPress={() => {
                  if (savedTranslations[audio.id]?.includes(surahId))
                    confirmDelete(audio, surahId, chapter.name_simple);
                  else if (!isDownloadingHere())
                    attempt(downloadTranslation(audio, [surahId]));
                }}
              />
            )}
            <Button
              label="Change"
              onPress={() => push({ name: 'settings', open: 'audio' })}
            />
          </View>
        </View>
      )}

      <View style={styles.buttons}>
        <Button
          small
          label={surahSaved ? '★ Surah bookmarked' : '☆ Bookmark surah'}
          onPress={() =>
            attempt(toggleBookmark(surahId, undefined, recitation?.id))
          }
        />
        <Button
          small
          label={`Translation: ${translationLabel}`}
          onPress={() => push({ name: 'settings', open: 'translations' })}
        />
      </View>
    </View>
  );

  return (
    <FlatList
      ref={list}
      data={verses ?? []}
      keyExtractor={verse => String(verse.number)}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <Loading what="this surah" failed={failed} onRetry={loadVerses} />
      }
      onScrollToIndexFailed={({ index }) =>
        setTimeout(
          () => list.current?.scrollToIndex({ index, animated: false }),
          200,
        )
      }
      renderItem={({ item: verse }) => {
        const saved = isBookmarked(surahId, verse.number);
        return (
          <View
            style={[styles.verse, current === verse.number && styles.playing]}
          >
            <View style={styles.verseBar}>
              <Text style={styles.verseKey}>
                {surahId}:{verse.number}
              </Text>
              <View style={styles.verseActions}>
                <Text
                  style={styles.verseAction}
                  onPress={() => playFromAyah(verse.number)}
                  accessibilityRole="button"
                  accessibilityLabel={`Play from ayah ${verse.number}`}
                >
                  ▶
                </Text>
                <Text
                  style={styles.verseAction}
                  onPress={() =>
                    attempt(
                      toggleBookmark(surahId, verse.number, recitation?.id),
                    )
                  }
                  accessibilityRole="button"
                  accessibilityLabel={
                    saved ? 'Remove bookmark' : `Bookmark ayah ${verse.number}`
                  }
                >
                  {saved ? '★' : '☆'}
                </Text>
              </View>
            </View>
            <Text style={styles.arabic}>{verse.text}</Text>
            {verse.translations.map(translation => (
              <View key={translation.translationId} style={styles.translation}>
                {verse.translations.length > 1 && (
                  <Text style={styles.translator}>
                    {names[translation.translationId]}
                  </Text>
                )}
                <Text
                  style={[
                    styles.translationText,
                    rightToLeft.test(translation.text) && styles.rtl,
                  ]}
                >
                  {readableTranslation(translation.text)}
                </Text>
              </View>
            ))}
          </View>
        );
      }}
    />
  );
}

/** Urdu, Persian and other translations in Arabic script read right to left. */
const rightToLeft = /[\u0600-\u06FF]/;

/**
 * The ayah being heard: from the track when its translation is playing, or from timings when a
 * reciter that has them is playing this surah.
 */
function useCurrentAyah(
  surahId: number,
  recitation: Recitation | undefined,
  timings: readonly AyahTiming[] | undefined,
) {
  const track = useActiveTrack();
  const { position } = useProgress(1000);
  if (isTranslationTrack(track))
    return track.surahId === surahId ? track.ayah : undefined;
  const here =
    track?.surahId === surahId && track?.recitationId === recitation?.id;
  if (!here || !timings) return undefined;
  let ayah: number | undefined;
  for (const timing of timings) {
    if (timing.start <= position) ayah = timing.ayah;
    else break;
  }
  return ayah;
}

const styles = StyleSheet.create({
  top: { padding: 20, gap: 8 },
  arabicTitle: { color: colours.text, fontSize: 28, writingDirection: 'rtl' },
  card: {
    marginTop: 8,
    padding: 16,
    gap: 4,
    borderRadius: 16,
    backgroundColor: colours.surface,
  },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  verse: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colours.border,
  },
  playing: { backgroundColor: colours.playing },
  verseBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  verseKey: { color: colours.muted, fontSize: 16, fontWeight: '800' },
  verseActions: { flexDirection: 'row', gap: 4 },
  verseAction: {
    color: colours.accent,
    fontSize: 22,
    minWidth: 48,
    lineHeight: 44,
    textAlign: 'center',
  },
  arabic: {
    color: colours.text,
    fontSize: 30,
    lineHeight: 58,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  translation: { gap: 2 },
  translator: { color: colours.accent, fontSize: 13, fontWeight: '700' },
  translationText: { color: '#E6E6E6', fontSize: 18, lineHeight: 27 },
  rtl: {
    textAlign: 'right',
    writingDirection: 'rtl',
    fontSize: 20,
    lineHeight: 34,
  },
});
