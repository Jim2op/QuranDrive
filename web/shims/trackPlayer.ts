/**
 * Browser stand-in for react-native-track-player, built on one <audio> element. It implements only
 * what src/ uses, with the same names, events and queue behaviour, so the shared playback code runs
 * unchanged. Media keys and the browser's media controls send the same remote events as a car.
 */
import { useEffect, useState } from 'react';

export enum Event {
  PlaybackState = 'playback-state',
  PlaybackError = 'playback-error',
  PlaybackQueueEnded = 'playback-queue-ended',
  PlaybackActiveTrackChanged = 'playback-active-track-changed',
  PlaybackProgressUpdated = 'playback-progress-updated',
  RemotePlay = 'remote-play',
  RemotePause = 'remote-pause',
  RemoteStop = 'remote-stop',
  RemoteNext = 'remote-next',
  RemotePrevious = 'remote-previous',
  RemoteSeek = 'remote-seek',
}

export enum State {
  None = 'none',
  Ready = 'ready',
  Playing = 'playing',
  Paused = 'paused',
  Stopped = 'stopped',
  Loading = 'loading',
  Buffering = 'buffering',
  Error = 'error',
  Ended = 'ended',
}

// Native-only settings, accepted and ignored.
export const Capability = {
  Play: 0,
  Pause: 1,
  SkipToNext: 2,
  SkipToPrevious: 3,
  SeekTo: 4,
} as const;
export const AndroidAudioContentType = { Speech: 'speech' } as const;
export const AppKilledPlaybackBehavior = {
  ContinuePlayback: 'continue-playback',
} as const;
export const IOSCategory = { Playback: 'playback' } as const;
export const IOSCategoryMode = { SpokenAudio: 'spokenAudio' } as const;

export interface Track {
  url: string;
  title?: string;
  artist?: string;
  album?: string;
  [key: string]: unknown;
}

type Listener = (payload: any) => void;
const listeners = new Map<string, Set<Listener>>();

function emit(event: string, payload: unknown = {}) {
  listeners.get(event)?.forEach(listener => listener(payload));
}

const audio = new Audio();
audio.preload = 'auto';

let queue: Track[] = [];
let index = -1;
let state: State = State.None;
let playWhenReady = false;
let pendingSeek: number | undefined;
let progressTimer: ReturnType<typeof setInterval> | undefined;

function setState(next: State) {
  if (next === state) return;
  state = next;
  emit(Event.PlaybackState, { state });
  if ('mediaSession' in navigator) {
    navigator.mediaSession.playbackState =
      next === State.Playing
        ? 'playing'
        : next === State.Paused
        ? 'paused'
        : 'none';
  }
}

function load(next: number) {
  const lastIndex = index;
  const lastTrack = queue[lastIndex];
  const lastPosition = audio.currentTime || 0;
  index = next;
  const track = queue[next]!;
  audio.src = track.url;
  audio.load();
  setState(State.Loading);
  if (playWhenReady) audio.play().catch(onPlayRejected);
  updateMediaSession(track);
  emit(Event.PlaybackActiveTrackChanged, {
    lastIndex: lastIndex >= 0 ? lastIndex : undefined,
    lastTrack,
    lastPosition,
    index: next,
    track,
  });
}

function onPlayRejected(error: DOMException) {
  // Browsers only allow sound after a click or key press on the page.
  if (error.name === 'NotAllowedError') {
    playWhenReady = false;
    setState(State.Paused);
  } else if (error.name !== 'AbortError') {
    console.warn('[web player]', error);
  }
}

audio.addEventListener('loadedmetadata', () => {
  if (pendingSeek !== undefined) {
    audio.currentTime = pendingSeek;
    pendingSeek = undefined;
  }
});
audio.addEventListener('waiting', () => setState(State.Buffering));
audio.addEventListener('playing', () => setState(State.Playing));
audio.addEventListener('canplay', () => {
  if (audio.paused) setState(playWhenReady ? State.Buffering : State.Ready);
});
audio.addEventListener('pause', () => {
  if (!audio.ended && state !== State.Loading && state !== State.None)
    setState(State.Paused);
});
audio.addEventListener('ended', () => {
  if (index < queue.length - 1) {
    load(index + 1);
  } else {
    setState(State.Ended);
    emit(Event.PlaybackQueueEnded, {
      track: index,
      position: audio.currentTime,
    });
  }
});
audio.addEventListener('error', () => {
  if (!audio.src || index < 0) return;
  setState(State.Error);
  emit(Event.PlaybackError, {
    code: `web-media-${audio.error?.code ?? 0}`,
    message: audio.error?.message || 'Could not load audio',
  });
});

function updateMediaSession(track: Track) {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: track.artist,
    album: track.album,
  });
}

if ('mediaSession' in navigator) {
  const handlers: [MediaSessionAction, () => void][] = [
    ['play', () => emit(Event.RemotePlay)],
    ['pause', () => emit(Event.RemotePause)],
    ['stop', () => emit(Event.RemoteStop)],
    ['nexttrack', () => emit(Event.RemoteNext)],
    ['previoustrack', () => emit(Event.RemotePrevious)],
  ];
  handlers.forEach(([action, handler]) =>
    navigator.mediaSession.setActionHandler(action, handler),
  );
  navigator.mediaSession.setActionHandler('seekto', details =>
    emit(Event.RemoteSeek, { position: details.seekTime ?? 0 }),
  );
}

const TrackPlayer = {
  async setupPlayer(_options?: unknown) {},

  async updateOptions(options: { progressUpdateEventInterval?: number }) {
    if (progressTimer) clearInterval(progressTimer);
    const seconds = options.progressUpdateEventInterval;
    if (!seconds) return;
    progressTimer = setInterval(() => {
      if (state !== State.Playing) return;
      emit(Event.PlaybackProgressUpdated, { ...progress(), track: index });
    }, seconds * 1000);
  },

  registerPlaybackService(factory: () => () => Promise<void>) {
    void factory()();
  },

  addEventListener(event: Event, listener: Listener) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event)!.add(listener);
    return {
      remove: () => {
        listeners.get(event)?.delete(listener);
      },
    };
  },

  async reset() {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    queue = [];
    index = -1;
    pendingSeek = undefined;
    setState(State.None);
    emit(Event.PlaybackActiveTrackChanged, {
      lastPosition: 0,
      index: undefined,
    });
  },

  async add(tracks: Track | Track[]) {
    queue.push(...(Array.isArray(tracks) ? tracks : [tracks]));
    if (index < 0 && queue.length > 0) load(0);
  },

  async skip(next: number, initialPosition = -1) {
    if (next < 0 || next >= queue.length)
      throw new Error('The track index is out of bounds');
    if (initialPosition >= 0) pendingSeek = initialPosition;
    if (next !== index) load(next);
    else if (initialPosition >= 0 && audio.readyState > 0) {
      audio.currentTime = initialPosition;
      pendingSeek = undefined;
    }
  },

  async skipToNext() {
    if (index < queue.length - 1) load(index + 1);
  },

  async skipToPrevious() {
    if (index > 0) load(index - 1);
  },

  async play() {
    playWhenReady = true;
    if (state === State.Ended) audio.currentTime = 0;
    await audio.play().catch(onPlayRejected);
  },

  async pause() {
    playWhenReady = false;
    audio.pause();
  },

  async seekTo(position: number) {
    if (audio.readyState > 0) audio.currentTime = position;
    else pendingSeek = position;
  },

  async retry() {
    pendingSeek = audio.currentTime;
    audio.load();
    if (playWhenReady) await audio.play().catch(onPlayRejected);
  },

  getProgress: async () => progress(),
  getActiveTrackIndex: async () => (index >= 0 ? index : undefined),
  getActiveTrack: async () => queue[index],
  getQueue: async () => [...queue],
  getPlayWhenReady: async () => playWhenReady,
  getPlaybackState: async () => ({ state }),
};

function progress() {
  const { buffered, currentTime, duration } = audio;
  return {
    position: currentTime || 0,
    duration: Number.isFinite(duration) ? duration : 0,
    buffered: buffered.length > 0 ? buffered.end(buffered.length - 1) : 0,
  };
}

export default TrackPlayer;

export function usePlaybackState() {
  const [current, setCurrent] = useState(state);
  useEffect(() => {
    setCurrent(state);
    return TrackPlayer.addEventListener(Event.PlaybackState, payload =>
      setCurrent(payload.state),
    ).remove;
  }, []);
  return { state: current };
}

export function useActiveTrack(): Track | undefined {
  const [track, setTrack] = useState(queue[index]);
  useEffect(() => {
    setTrack(queue[index]);
    return TrackPlayer.addEventListener(
      Event.PlaybackActiveTrackChanged,
      payload => setTrack(payload.track),
    ).remove;
  }, []);
  return track;
}

export function useProgress(intervalMs = 500) {
  const [value, setValue] = useState(progress);
  useEffect(() => {
    const timer = setInterval(() => setValue(progress()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return value;
}

/** For the car simulator: acts as if a button on the car or steering wheel was pressed. */
export function pressCarButton(event: Event, payload: unknown = {}) {
  emit(event, payload);
}
