import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getMenu, play, TABS, type MenuItem } from '../src/car/menu';
import { savePosition } from '../src/player/playback';
import { resumePoint } from '../src/player/resumeStore';
import { bookmarks } from '../src/storage/bookmarks';
import { favourites } from '../src/storage/favourites';
import { translationDownloads } from '../src/offline/translationDownloads';
import { colours } from '../src/ui/theme';
import {
  Event,
  pressCarButton,
  State,
  useActiveTrack,
  usePlaybackState,
  useProgress,
} from './shims/trackPlayer';

/**
 * Stands in for the CarPlay / Android Auto screen. Lists come from src/car/menu.ts, exactly as the
 * real car integrations get them, and the transport buttons send the same remote events as a car.
 */
type Screen =
  | { id: string; title: string }
  | { id: 'now-playing'; title: 'Now Playing' };

export function CarDisplay() {
  const [connected, setConnected] = useState(true);
  const [stack, setStack] = useState<Screen[]>([TABS[0]]);
  const top = stack[stack.length - 1]!;
  const track = useActiveTrack();

  const disconnect = () => {
    // Like switching the engine off: audio stops and the position is saved.
    pressCarButton(Event.RemotePause);
    savePosition().catch(console.warn);
    setConnected(false);
  };

  if (!connected) {
    return (
      <View style={[styles.car, styles.centre]}>
        <Text style={styles.muted}>Car is off</Text>
        <CarButton
          label="Turn on and connect"
          onPress={() => {
            setStack([TABS[0]]);
            setConnected(true);
          }}
        />
      </View>
    );
  }

  const push = (screen: Screen) => setStack(current => [...current, screen]);
  const back = () =>
    setStack(current => (current.length > 1 ? current.slice(0, -1) : current));

  return (
    <View style={styles.car}>
      <View style={styles.bar}>
        {stack.length > 1 ? (
          <Pressable
            onPress={back}
            style={styles.barButton}
            accessibilityRole="button"
          >
            <Text style={styles.barAction}>‹ Back</Text>
          </Pressable>
        ) : (
          <View style={styles.barButton} />
        )}
        <Text style={styles.barTitle} numberOfLines={1}>
          {top.title}
        </Text>
        {track && top.id !== 'now-playing' ? (
          <Pressable
            onPress={() => push({ id: 'now-playing', title: 'Now Playing' })}
            style={[styles.barButton, styles.barRight]}
            accessibilityRole="button"
          >
            <Text style={styles.barAction}>Now Playing ›</Text>
          </Pressable>
        ) : (
          <View style={styles.barButton} />
        )}
      </View>
      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map(tab => {
          const selected = stack[0]?.id === tab.id && top.id !== 'now-playing';
          return (
            <Pressable
              key={tab.id}
              onPress={() => setStack([tab])}
              style={[styles.tab, selected && styles.tabSelected]}
              accessibilityRole="tab"
              accessibilityLabel={tab.title}
              accessibilityState={{ selected }}
            >
              <Text
                style={[styles.tabText, selected && styles.tabTextSelected]}
              >
                {tab.title}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {top.id === 'now-playing' ? (
        <NowPlaying onSurahs={back} />
      ) : (
        <MenuList
          key={top.id}
          menuId={top.id}
          onOpen={item => push({ id: item.id, title: item.title })}
          onPlaying={() => push({ id: 'now-playing', title: 'Now Playing' })}
        />
      )}
      <Pressable
        onPress={disconnect}
        style={styles.power}
        accessibilityRole="button"
      >
        <Text style={styles.powerText}>⏻ Turn car off</Text>
      </Pressable>
    </View>
  );
}

function MenuList(props: {
  menuId: string;
  onOpen: (item: MenuItem) => void;
  onPlaying: () => void;
}) {
  const { menuId, onOpen, onPlaying } = props;
  const [items, setItems] = useState<MenuItem[]>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<string>();

  const load = useCallback(() => {
    setError(undefined);
    getMenu(menuId).then(setItems, failure =>
      setError(String(failure?.message ?? failure)),
    );
  }, [menuId]);

  useEffect(() => {
    load();
    if (!['quran', 'bookmarks', 'downloads'].includes(menuId)) return;
    const stops = [
      resumePoint,
      favourites,
      bookmarks,
      translationDownloads,
    ].map(store => store.subscribe(load));
    return () => stops.forEach(stop => stop());
  }, [load, menuId]);

  const select = async (item: MenuItem) => {
    if (!item.playable) return onOpen(item);
    setBusy(item.id);
    try {
      await play(item.id);
      onPlaying();
    } catch (failure) {
      window.alert(
        `Could not play.\n\n${String((failure as Error)?.message ?? failure)}`,
      );
    } finally {
      setBusy(undefined);
    }
  };

  if (error) {
    return (
      <View style={styles.centre}>
        <Text style={styles.muted}>Could not load</Text>
        <Text style={styles.small}>{error}</Text>
        <CarButton label="Try again" onPress={load} />
      </View>
    );
  }
  if (!items) {
    return (
      <View style={styles.centre}>
        <ActivityIndicator size="large" color={colours.text} />
      </View>
    );
  }
  return (
    <FlatList
      data={items}
      keyExtractor={(item, i) => `${i}:${item.id}`}
      renderItem={({ item, index }) => (
        <>
          {item.group && item.group !== items[index - 1]?.group && (
            <Text style={styles.section}>{item.group}</Text>
          )}
          <Pressable
            onPress={() => select(item)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <View style={styles.rowText}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {item.title}
              </Text>
              {item.subtitle ? (
                <Text style={styles.rowSubtitle} numberOfLines={1}>
                  {item.subtitle}
                </Text>
              ) : null}
            </View>
            {busy === item.id ? (
              <ActivityIndicator color={colours.text} />
            ) : (
              <Text style={styles.chevron}>{item.playable ? '▶' : '›'}</Text>
            )}
          </Pressable>
        </>
      )}
    />
  );
}

function NowPlaying(props: { onSurahs: () => void }) {
  const track = useActiveTrack();
  const { state } = usePlaybackState();
  const { position, duration, buffered } = useProgress(500);
  const playing =
    state === State.Playing ||
    state === State.Buffering ||
    state === State.Loading;
  const width = (value: number) =>
    `${duration > 0 ? (value / duration) * 100 : 0}%` as const;

  return (
    <View style={styles.nowPlaying}>
      <Text style={styles.npTitle} numberOfLines={1}>
        {track?.title ?? '—'}
      </Text>
      <Text style={styles.npArtist} numberOfLines={1}>
        {track?.artist ?? ''}
      </Text>
      <Text style={styles.small}>{state}</Text>
      {track?.isLiveStream ? (
        <Text style={styles.small}>● Live</Text>
      ) : (
        <>
          <View style={styles.track}>
            <View style={[styles.buffered, { width: width(buffered) }]} />
            <View style={[styles.played, { width: width(position) }]} />
          </View>
          <View style={styles.times}>
            <Text style={styles.small}>{clock(position)}</Text>
            <Text style={styles.small}>{clock(duration)}</Text>
          </View>
        </>
      )}
      <View style={styles.transport}>
        <CarButton
          label="⏮"
          onPress={() => pressCarButton(Event.RemotePrevious)}
        />
        <CarButton
          label={playing ? '⏸' : '▶'}
          onPress={() =>
            pressCarButton(playing ? Event.RemotePause : Event.RemotePlay)
          }
          wide
        />
        <CarButton label="⏭" onPress={() => pressCarButton(Event.RemoteNext)} />
      </View>
      <Pressable onPress={props.onSurahs} accessibilityRole="button">
        <Text style={styles.barAction}>Surahs</Text>
      </Pressable>
    </View>
  );
}

function clock(seconds: number) {
  const s = Math.floor(seconds);
  const parts = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60];
  return (parts[0] ? parts : parts.slice(1))
    .map((n, i) => (i === 0 ? String(n) : String(n).padStart(2, '0')))
    .join(':');
}

function CarButton(props: {
  label: string;
  onPress: () => void;
  wide?: boolean;
}) {
  return (
    <Pressable
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.carButton,
        props.wide && styles.wide,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
    >
      <Text style={styles.carButtonText}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colours.border,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabSelected: { borderBottomColor: colours.accent },
  tabText: { color: colours.muted, fontSize: 20, fontWeight: '700' },
  tabTextSelected: { color: colours.accent },
  car: {
    width: 800,
    height: 480,
    backgroundColor: '#000',
    borderRadius: 18,
    borderWidth: 10,
    borderColor: '#1C1C1E',
    overflow: 'hidden',
  },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  bar: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colours.border,
  },
  barButton: {
    width: 170,
    paddingHorizontal: 16,
    height: '100%',
    justifyContent: 'center',
  },
  barRight: { alignItems: 'flex-end' },
  barTitle: {
    flex: 1,
    textAlign: 'center',
    color: colours.text,
    fontSize: 24,
    fontWeight: '800',
  },
  barAction: { color: colours.accent, fontSize: 20, fontWeight: '700' },
  section: {
    color: colours.muted,
    fontSize: 16,
    fontWeight: '800',
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 4,
    textTransform: 'uppercase',
  },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colours.border,
  },
  pressed: { backgroundColor: '#2C2C2E' },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: colours.text, fontSize: 24, fontWeight: '700' },
  rowSubtitle: { color: colours.muted, fontSize: 18 },
  chevron: { color: colours.muted, fontSize: 24, marginLeft: 16 },
  muted: { color: colours.muted, fontSize: 24, fontWeight: '700' },
  small: { color: colours.muted, fontSize: 16 },
  nowPlaying: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 24,
  },
  npTitle: { color: colours.text, fontSize: 36, fontWeight: '800' },
  npArtist: { color: colours.muted, fontSize: 22, fontWeight: '600' },
  track: {
    width: '90%',
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2C2C2E',
    marginTop: 16,
    overflow: 'hidden',
  },
  buffered: {
    position: 'absolute',
    height: '100%',
    backgroundColor: '#48484A',
  },
  played: {
    position: 'absolute',
    height: '100%',
    backgroundColor: colours.text,
  },
  times: {
    width: '90%',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  transport: { flexDirection: 'row', gap: 24, marginVertical: 12 },
  carButton: {
    minWidth: 96,
    height: 72,
    paddingHorizontal: 20,
    borderRadius: 36,
    backgroundColor: '#2C2C2E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wide: { minWidth: 140 },
  carButtonText: { color: colours.text, fontSize: 28, fontWeight: '800' },
  power: { position: 'absolute', right: 16, bottom: 12, padding: 8 },
  powerText: { color: colours.muted, fontSize: 14 },
});
