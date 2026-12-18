import React from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import {
  activeDownload,
  cancelDownloads,
  deleteDownload,
  download,
  downloads,
  downloadsSupported,
} from '../../offline/downloads';
import { playFrom } from '../../player/playback';
import { favourites, toggleFavourite } from '../../storage/favourites';
import { attempt, Button, Header, Row } from '../components';
import { useObservable } from '../hooks';
import { useCatalog } from '../navigation';

/** One reciter's surahs: tap to play, and download for offline listening. */
export function Reciter(props: { recitationId: number }) {
  const { chapters, recitations } = useCatalog();
  const recitation = recitations.find(item => item.id === props.recitationId)!;
  const saved = useObservable(downloads)[recitation.id] ?? [];
  const active = useObservable(activeDownload);
  const isStarred = useObservable(favourites).includes(recitation.id);

  const downloadAction = (surahId: number) => {
    if (!downloadsSupported) return undefined;
    if (active?.recitationId === recitation.id && active.surahId === surahId) {
      return `${Math.round(active.progress * 100)}%`;
    }
    return saved.includes(surahId) ? '✓' : '↓';
  };

  return (
    <>
      <Header
        title={recitation.reciterName}
        subtitle={recitation.recitationName}
      />
      <View style={styles.buttons}>
        <Button
          small
          label={isStarred ? '★ Bookmarked' : '☆ Bookmark reciter'}
          onPress={() => attempt(toggleFavourite(recitation.id))}
        />
        {downloadsSupported && active && (
          <Button
            small
            label={`Stop downloading (${active.remaining} left)`}
            onPress={cancelDownloads}
          />
        )}
        {downloadsSupported &&
          !active &&
          saved.length < recitation.surahIds.length && (
            <Button
              small
              label="Download all"
              onPress={() => attempt(download(recitation, recitation.surahIds))}
            />
          )}
      </View>
      <FlatList
        data={recitation.surahIds}
        keyExtractor={String}
        renderItem={({ item: surahId }) => {
          const chapter = chapters[surahId - 1]!;
          const isSaved = saved.includes(surahId);
          return (
            <Row
              title={`${chapter.id}. ${chapter.name_simple}`}
              subtitle={chapter.name_arabic}
              onPress={() =>
                attempt(
                  playFrom({
                    recitationId: recitation.id,
                    surahId,
                    position: 0,
                    offline: false,
                  }),
                )
              }
              action={downloadAction(surahId)}
              actionLabel={isSaved ? 'Delete download' : 'Download'}
              onAction={() =>
                isSaved
                  ? Alert.alert('Delete this download?', chapter.name_simple, [
                      { text: 'Keep', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () =>
                          attempt(deleteDownload(recitation.id, surahId)),
                      },
                    ])
                  : attempt(download(recitation, [surahId]))
              }
            />
          );
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
});
