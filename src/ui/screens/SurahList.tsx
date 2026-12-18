import React, { useState } from 'react';
import { FlatList } from 'react-native';
import {
  bookmarks,
  isBookmarked,
  toggleBookmark,
} from '../../storage/bookmarks';
import { attempt, Header, Row, SearchBox } from '../components';
import { useObservable } from '../hooks';
import { useCatalog, useNavigation } from '../navigation';

export function SurahList() {
  const { chapters } = useCatalog();
  const { push } = useNavigation();
  const [filter, setFilter] = useState('');
  useObservable(bookmarks);

  const query = filter.trim().toLowerCase();
  const visible = chapters.filter(
    chapter =>
      !query ||
      String(chapter.id) === query ||
      chapter.name_simple.toLowerCase().includes(query) ||
      chapter.name_arabic.includes(filter.trim()),
  );

  return (
    <>
      <Header title="Surahs" />
      <SearchBox
        value={filter}
        onChange={setFilter}
        placeholder="Search by name or number"
      />
      <FlatList
        data={visible}
        keyExtractor={chapter => String(chapter.id)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item: chapter }) => {
          const saved = isBookmarked(chapter.id);
          return (
            <Row
              title={`${chapter.id}. ${chapter.name_simple}`}
              subtitle={`${chapter.name_arabic}  ·  ${chapter.verses_count} ayahs`}
              onPress={() => push({ name: 'surah', surahId: chapter.id })}
              action={saved ? '★' : '☆'}
              actionLabel={saved ? 'Remove bookmark' : 'Bookmark surah'}
              onAction={() => attempt(toggleBookmark(chapter.id))}
            />
          );
        }}
      />
    </>
  );
}
