import React from 'react';
import { ScrollView, Text } from 'react-native';
import { playAyah, playSurah } from '../../player/playback';
import { bookmarks, toggleBookmark } from '../../storage/bookmarks';
import { favourites, toggleFavourite } from '../../storage/favourites';
import { attempt, Header, Row, SectionHeading, styles } from '../components';
import { useObservable } from '../hooks';
import { useCatalog, useNavigation } from '../navigation';

/** Saved ayahs, surahs and reciters. The car shows the same list under Bookmarks. */
export function Bookmarks() {
  const { chapters, recitations } = useCatalog();
  const { push } = useNavigation();
  const saved = useObservable(bookmarks);
  const starred = useObservable(favourites);
  const reciterName = (id?: number) =>
    recitations.find(item => item.id === id)?.reciterName;

  const ayahs = saved.filter(bookmark => bookmark.ayah !== undefined);
  const surahs = saved.filter(bookmark => bookmark.ayah === undefined);
  const reciters = starred.flatMap(
    id => recitations.find(item => item.id === id) ?? [],
  );
  return (
    <ScrollView>
      <Header title="Bookmarks" />
      {ayahs.length + surahs.length + reciters.length === 0 && (
        <Text style={[styles.subtitle, { paddingHorizontal: 20 }]}>
          Tap ☆ next to an ayah, a surah or a reciter to save it here. Bookmarks
          are also in the car, under Bookmarks.
        </Text>
      )}

      {ayahs.length > 0 && <SectionHeading title="Ayahs" />}
      {ayahs.map(bookmark => {
        const chapter = chapters[bookmark.surahId - 1]!;
        const ayah = bookmark.ayah!;
        return (
          <Row
            key={`${chapter.id}:${ayah}`}
            title={`${chapter.name_simple} ${chapter.id}:${ayah}`}
            subtitle={reciterName(bookmark.recitationId) ?? chapter.name_arabic}
            onPress={() => push({ name: 'surah', surahId: chapter.id, ayah })}
            action="▶"
            actionLabel="Play from this ayah"
            onAction={() =>
              attempt(playAyah(chapter.id, ayah, bookmark.recitationId))
            }
            onRemove={() => attempt(toggleBookmark(chapter.id, ayah))}
            removeLabel={`Remove bookmark ${chapter.id}:${ayah}`}
          />
        );
      })}

      {surahs.length > 0 && <SectionHeading title="Surahs" />}
      {surahs.map(bookmark => {
        const chapter = chapters[bookmark.surahId - 1]!;
        return (
          <Row
            key={chapter.id}
            title={`${chapter.id}. ${chapter.name_simple}`}
            subtitle={reciterName(bookmark.recitationId) ?? chapter.name_arabic}
            onPress={() => push({ name: 'surah', surahId: chapter.id })}
            action="▶"
            actionLabel="Play surah"
            onAction={() =>
              attempt(playSurah(chapter.id, bookmark.recitationId))
            }
            onRemove={() => attempt(toggleBookmark(chapter.id))}
            removeLabel={`Remove bookmark ${chapter.name_simple}`}
          />
        );
      })}

      {reciters.length > 0 && <SectionHeading title="Reciters" />}
      {reciters.map(item => (
        <Row
          key={item.id}
          title={item.reciterName}
          subtitle={item.recitationName}
          onPress={() => push({ name: 'reciter', recitationId: item.id })}
          onRemove={() => attempt(toggleFavourite(item.id))}
          removeLabel={`Remove bookmark ${item.reciterName}`}
        />
      ))}
    </ScrollView>
  );
}
