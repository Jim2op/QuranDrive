import React, { useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  PermissionsAndroid,
  Platform,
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
} from './navigation';
import { Bookmarks } from './screens/Bookmarks';
import { Home } from './screens/Home';
import { Reciter } from './screens/Reciter';
import { ReciterPicker } from './screens/ReciterPicker';
import { Reciters } from './screens/Reciters';
import { Stations } from './screens/Stations';
import { TranslationAudio } from './screens/TranslationAudio';
import { Surah } from './screens/Surah';
import { SurahList } from './screens/SurahList';
import { Translations } from './screens/Translations';
import { colours } from './theme';

/** Companion phone app: reading, bookmarks, translations and downloads. The car uses src/car. */

const loadCatalog = async () => {
  const [chapters, recitations] = await Promise.all([
    getChapters(),
    getRecitations(),
  ]);
  return { chapters, recitations };
};

export default function App() {
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }]);
  const { data, failed, reload } = useLoad(loadCatalog);

  const navigation = useMemo<Navigation>(
    () => ({
      push: route => setStack(current => [...current, route]),
      back: () =>
        setStack(current =>
          current.length > 1 ? current.slice(0, -1) : current,
        ),
    }),
    [],
  );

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
                <Screen key={stack.length} route={route} />
              </View>
              <Player />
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
    case 'home':
      return <Home />;
    case 'surahs':
      return <SurahList />;
    case 'surah':
      return <Surah surahId={route.surahId} ayah={route.ayah} />;
    case 'pickReciter':
      return <ReciterPicker surahId={route.surahId} />;
    case 'reciters':
      return <Reciters />;
    case 'reciter':
      return <Reciter recitationId={route.recitationId} />;
    case 'bookmarks':
      return <Bookmarks />;
    case 'translations':
      return <Translations />;
    case 'stations':
      return <Stations />;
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
          onPress={() => push({ name: 'stations' })}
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
            push({ name: 'surah', surahId: track.surahId as number })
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
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
});
