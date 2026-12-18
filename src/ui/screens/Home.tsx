import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { bookmarks } from '../../storage/bookmarks';
import { favourites } from '../../storage/favourites';
import { settings } from '../../storage/settings';
import { Header } from '../components';
import { useObservable } from '../hooks';
import { useNavigation, type Route } from '../navigation';
import { colours } from '../theme';

export function Home() {
  const { push } = useNavigation();
  const saved =
    useObservable(bookmarks).length + useObservable(favourites).length;
  const translations = useObservable(settings).translationIds.length;

  const tiles: { title: string; detail: string; route: Route }[] = [
    {
      title: 'Surahs',
      detail: 'Choose a surah, then a reciter',
      route: { name: 'surahs' },
    },
    {
      title: 'Reciters',
      detail: 'Choose a reciter, then a surah',
      route: { name: 'reciters' },
    },
    {
      title: 'Bookmarks',
      detail: saved ? `${saved} saved` : 'Ayahs, surahs and reciters',
      route: { name: 'bookmarks' },
    },
    {
      title: 'Translations',
      detail:
        translations === 0
          ? 'Arabic only'
          : `${translations} shown under each ayah`,
      route: { name: 'translations' },
    },
    {
      title: 'Translation audio',
      detail: 'Translations read aloud, by surah or live. Downloadable',
      route: { name: 'stations' },
    },
  ];

  return (
    <ScrollView>
      <Header title="QuranDrive" back={false} />
      <View style={styles.tiles}>
        {tiles.map(tile => (
          <Pressable
            key={tile.title}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            onPress={() => push(tile.route)}
            accessibilityRole="button"
          >
            <Text style={styles.tileTitle}>{tile.title}</Text>
            <Text style={styles.tileDetail}>{tile.detail}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tiles: { padding: 16, gap: 12 },
  tile: {
    minHeight: 96,
    padding: 20,
    borderRadius: 18,
    backgroundColor: colours.surface,
    borderWidth: 1,
    borderColor: colours.border,
    justifyContent: 'center',
    gap: 4,
  },
  pressed: { borderColor: colours.accent },
  tileTitle: { color: colours.text, fontSize: 26, fontWeight: '800' },
  tileDetail: { color: colours.muted, fontSize: 16, fontWeight: '500' },
});
