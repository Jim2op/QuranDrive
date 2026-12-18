import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  bookmarks,
  isBookmarked,
  toggleBookmark,
} from '../../storage/bookmarks';
import { useQuranChoices } from '../choices';
import {
  attempt,
  Header,
  Row,
  SearchBox,
  styles as shared,
} from '../components';
import { useObservable } from '../hooks';
import { useCatalog, useNavigation, type SettingsSection } from '../navigation';
import { colours } from '../theme';

/**
 * The Quran tab: what it plays and shows (reciter, translations, translation audio), with one
 * place to edit them all, then every surah.
 */
export function Quran() {
  const { chapters } = useCatalog();
  const { push } = useNavigation();
  const choices = useQuranChoices();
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

  const lines: { section: SettingsSection; label: string; value: string }[] = [
    {
      section: 'reciter',
      label: 'Reciter',
      value: choices.reciter?.reciterName ?? '…',
    },
    {
      section: 'translations',
      label: 'Translation',
      value:
        choices.translations === undefined
          ? '…'
          : choices.shown.length === 0
          ? 'Arabic only'
          : choices.shown.map(item => item.name).join(', '),
    },
    {
      section: 'audio',
      label: 'Audio translation',
      value: choices.audio?.name ?? '…',
    },
  ];

  const header = (
    <>
      <Header title="Quran" back={false} />
      <View style={styles.card}>
        {lines.map(line => (
          <Pressable
            key={line.section}
            style={styles.line}
            onPress={() => push({ name: 'settings', open: line.section })}
            accessibilityRole="button"
            accessibilityLabel={`${line.label}: ${line.value}. Change`}
          >
            <Text style={styles.label}>{line.label}</Text>
            <Text style={styles.value} numberOfLines={2}>
              {line.value}
            </Text>
          </Pressable>
        ))}
        <Pressable
          style={({ pressed }) => [styles.edit, pressed && styles.pressed]}
          onPress={() => push({ name: 'settings' })}
          accessibilityRole="button"
        >
          <Text style={styles.editText}>Edit reciter & translations</Text>
        </Pressable>
      </View>
      <SearchBox
        value={filter}
        onChange={setFilter}
        placeholder="Search surahs by name or number"
      />
    </>
  );

  return (
    <FlatList
      data={visible}
      keyExtractor={chapter => String(chapter.id)}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={header}
      ListEmptyComponent={
        <Text style={[shared.subtitle, { padding: 20 }]}>No matches</Text>
      }
      renderItem={({ item: chapter }) => {
        const saved = isBookmarked(chapter.id);
        return (
          <Row
            title={`${chapter.id}. ${chapter.name_simple}`}
            subtitle={`${chapter.verses_count} ayahs  ·  ${chapter.name_arabic}`}
            onPress={() => push({ name: 'surah', surahId: chapter.id })}
            action={saved ? '★' : '☆'}
            actionLabel={saved ? 'Remove bookmark' : 'Bookmark surah'}
            onAction={() => attempt(toggleBookmark(chapter.id))}
          />
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 16,
    gap: 10,
    borderRadius: 18,
    backgroundColor: colours.surface,
    borderWidth: 1,
    borderColor: colours.border,
  },
  line: { gap: 2 },
  label: { color: colours.muted, fontSize: 14, fontWeight: '600' },
  value: { color: colours.text, fontSize: 17, fontWeight: '700' },
  edit: {
    marginTop: 4,
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: colours.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.8 },
  editText: { color: colours.onAccent, fontSize: 18, fontWeight: '800' },
});
