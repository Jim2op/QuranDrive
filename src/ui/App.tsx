import React, { useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  PermissionsAndroid,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  State,
  useActiveTrack,
  usePlaybackState,
} from 'react-native-track-player';
import { getChapters, getRecitations } from '../api/catalog';
import {
  isStationTrack,
  nextSurah,
  pause,
  previousSurah,
  resume,
} from '../player/playback';
import { resumePoint } from '../player/resumeStore';
import { ensurePlayer } from '../player/setup';
import { attempt, Button, Loading, styles as shared } from './components';
import { useLoad, useObservable } from './hooks';
import {
  CatalogContext,
  NavigationContext,
  useCatalog,
  useNavigation,
  type Navigation,
  type Route,
  type Tab,
} from './navigation';
import { Bookmarks } from './screens/Bookmarks';
import { Quran } from './screens/Quran';
import { QuranSettings } from './screens/QuranSettings';
import { Reciter } from './screens/Reciter';
import { ReciterPicker } from './screens/ReciterPicker';
import { Surah } from './screens/Surah';
import { TranslationAudio } from './screens/TranslationAudio';
import { colours } from './theme';

/** Companion phone app: reading, bookmarks, translations and downloads. The car uses src/car. */

const loadCatalog = async () => {
  const [chapters, recitations] = await Promise.all([
    getChapters(),
    getRecitations(),
  ]);
  return { chapters, recitations };
};

const TABS: { id: Tab; title: string; root: Route }[] = [
  { id: 'quran', title: 'Quran', root: { name: 'quran' } },
  { id: 'bookmarks', title: 'Bookmarks', root: { name: 'bookmarks' } },
];

type Stacks = Record<Tab, Route[]>;
const firstStacks = (): Stacks => ({
  quran: [{ name: 'quran' }],
  bookmarks: [{ name: 'bookmarks' }],
});

export default function App() {
  const [tab, setTab] = useState<Tab>('quran');
  // Each tab keeps its own screens, so switching tabs returns to where you were.
  const [stacks, setStacks] = useState<Stacks>(firstStacks);
  const stack = stacks[tab];
  const { data, failed, reload } = useLoad(loadCatalog);

  const navigation = useMemo<Navigation>(
    () => ({
      push: (route, target = tab) => {
        setTab(target);
        setStacks(current => ({
          ...current,
          [target]: [...current[target], route],
        }));
      },
      back: () =>
        setStacks(current => ({
          ...current,
          [tab]:
            current[tab].length > 1 ? current[tab].slice(0, -1) : current[tab],
        })),
      canGoBack: stack.length > 1,
    }),
    [tab, stack.length],
  );

  /** Tapping the tab you are on goes back to its first screen. */
  const selectTab = (next: Tab) => {
    if (next === tab)
      setStacks(current => ({ ...current, [next]: current[next].slice(0, 1) }));
    setTab(next);
  };

  useEffect(() => {
    attempt(ensurePlayer());
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      attempt(
        PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS'),
      );
    }
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (stack.length === 1) return false;
        navigation.back();
        return true;
      },
    );
    return () => subscription.remove();
  }, [stack.length, navigation]);

  const route = stack[stack.length - 1]!;

  return (
    <SafeAreaProvider>
      <StatusBar
        barStyle="light-content"
        backgroundColor={colours.background}
      />
      <SafeAreaView style={styles.screen}>
        {data ? (
          <CatalogContext.Provider value={data}>
            <NavigationContext.Provider value={navigation}>
              <View style={styles.content}>
                <Screen key={`${tab}:${stack.length}`} route={route} />
              </View>
              <Player />
              <View style={styles.tabs} accessibilityRole="tablist">
                {TABS.map(item => {
                  const selected = item.id === tab;
                  return (
                    <Pressable
                      key={item.id}
                      style={[styles.tab, selected && styles.tabSelected]}
                      onPress={() => selectTab(item.id)}
                      accessibilityRole="tab"
                      accessibilityLabel={item.title}
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={[
                          styles.tabText,
                          selected && styles.tabTextSelected,
                        ]}
                      >
                        {item.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </NavigationContext.Provider>
          </CatalogContext.Provider>
        ) : (
          <Loading what="the reciters" failed={failed} onRetry={reload} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'quran':
      return <Quran />;
    case 'bookmarks':
      return <Bookmarks />;
    case 'settings':
      return <QuranSettings open={route.open} />;
    case 'surah':
      return <Surah surahId={route.surahId} ayah={route.ayah} />;
    case 'pickReciter':
      return <ReciterPicker surahId={route.surahId} />;
    case 'reciter':
      return <Reciter recitationId={route.recitationId} />;
    case 'translationAudio':
      return <TranslationAudio audioId={route.audioId} />;
  }
}

/** What is playing, or a Resume button for the last place listened to. */
function Player() {
  const { chapters, recitations } = useCatalog();
  const { push } = useNavigation();
  const { state } = usePlaybackState();
  const track = useActiveTrack();
  const last = useObservable(resumePoint);
  const playing =
    state === State.Playing ||
    state === State.Buffering ||
    state === State.Loading;

  if (track && isStationTrack(track)) {
    return (
      <View style={styles.player}>
        <Text
          style={shared.title}
          numberOfLines={1}
          onPress={() => push({ name: 'settings', open: 'audio' }, 'quran')}
        >
          {track.title}
        </Text>
        <Text style={shared.subtitle}>● Live translation</Text>
        <View style={styles.controls}>
          <Button
            primary
            label={playing ? 'Pause' : 'Play'}
            onPress={() => attempt(playing ? pause() : resume())}
          />
        </View>
      </View>
    );
  }

  if (track) {
    return (
      <View style={styles.player}>
        <Text
          style={shared.title}
          numberOfLines={1}
          onPress={() =>
            push({ name: 'surah', surahId: track.surahId as number }, 'quran')
          }
        >
          {track.title}
        </Text>
        <Text style={shared.subtitle} numberOfLines={1}>
          {track.artist}
        </Text>
        <View style={styles.controls}>
          <Button label="Previous" onPress={() => attempt(previousSurah())} />
          <Button
            primary
            label={playing ? 'Pause' : 'Play'}
            onPress={() => attempt(playing ? pause() : resume())}
          />
          <Button label="Next" onPress={() => attempt(nextSurah())} />
        </View>
      </View>
    );
  }

  const recitation =
    last && recitations.find(item => item.id === last.recitationId);
  const chapter = last && chapters[last.surahId - 1];
  if (!recitation || !chapter) return null;
  return (
    <View style={styles.player}>
      <Button
        primary
        label={`Resume ${chapter.name_simple}`}
        onPress={() => attempt(resume())}
      />
      <Text style={shared.subtitle}>{recitation.reciterName}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.background },
  content: { flex: 1 },
  player: {
    padding: 16,
    gap: 8,
    backgroundColor: colours.surface,
    borderTopWidth: 1,
    borderTopColor: colours.border,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colours.background,
    borderTopWidth: 1,
    borderTopColor: colours.border,
  },
  tab: {
    flex: 1,
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 3,
    borderTopColor: 'transparent',
  },
  tabSelected: { borderTopColor: colours.accent },
  tabText: { color: colours.muted, fontSize: 18, fontWeight: '700' },
  tabTextSelected: { color: colours.accent },
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
});
