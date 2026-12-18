import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Event,
  State,
  useActiveTrack,
  usePlaybackState,
  useProgress,
} from './shims/trackPlayer';
import TrackPlayer from './shims/trackPlayer';

/** What is saved and what the player is doing, so Resume and retries can be checked by eye. */
export function DebugPanel() {
  const [saved, setSaved] = useState<string>();
  const [log, setLog] = useState<string[]>([]);
  const { state } = usePlaybackState();
  const track = useActiveTrack();
  const { position, buffered } = useProgress(1000);

  useEffect(() => {
    const read = () =>
      setSaved(localStorage.getItem('qurandrive:resume') ?? 'nothing yet');
    read();
    const timer = setInterval(read, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const add = (line: string) =>
      setLog(lines =>
        [`${new Date().toLocaleTimeString()}  ${line}`, ...lines].slice(0, 12),
      );
    const subscriptions = [
      TrackPlayer.addEventListener(Event.PlaybackState, ({ state: next }) =>
        add(`state ${next}`),
      ),
      TrackPlayer.addEventListener(
        Event.PlaybackActiveTrackChanged,
        ({ track: next }) =>
          add(
            `track ${next ? `${next.title} (surah ${next.surahId})` : 'none'}`,
          ),
      ),
      TrackPlayer.addEventListener(Event.PlaybackError, ({ message }) =>
        add(`error ${message}`),
      ),
    ];
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, []);

  const clear = () => {
    if (
      !window.confirm(
        'Clear saved Resume point, favourites and cached API data?',
      )
    )
      return;
    Object.keys(localStorage)
      .filter(key => key.startsWith('qurandrive:'))
      .forEach(key => localStorage.removeItem(key));
    window.location.reload();
  };

  return (
    <View style={styles.panel}>
      <Text style={styles.heading}>Debug</Text>
      <Text style={styles.line}>
        Player: {state ?? State.None} · {track ? `${track.title}` : 'no track'}{' '}
        · {position.toFixed(1)}s (buffered to {buffered.toFixed(0)}s)
      </Text>
      <Text style={styles.line}>Saved Resume point: {saved}</Text>
      {log.map(line => (
        <Text key={line} style={styles.log}>
          {line}
        </Text>
      ))}
      <Pressable
        onPress={clear}
        style={styles.button}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>Clear saved data</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: 800,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#121212',
    gap: 4,
  },
  heading: { color: '#fff', fontSize: 18, fontWeight: '800', marginBottom: 4 },
  line: { color: '#ddd', fontSize: 14, fontFamily: 'monospace' },
  log: { color: '#999', fontSize: 13, fontFamily: 'monospace' },
  button: {
    alignSelf: 'flex-start',
    marginTop: 8,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#444',
  },
  buttonText: { color: '#ddd', fontSize: 14 },
});
