import TrackPlayer, { Event, State } from 'react-native-track-player';
import {
  nextSurah,
  onProgress,
  onQueueEnded,
  onTrackChanged,
  pause,
  previousSurah,
  resume,
  savePosition,
  seekTo,
} from './playback';

const RETRY_DELAYS_S = [1, 2, 5, 10, 20, 30, 60];

const run = (work: Promise<unknown>) => {
  work.catch(error => console.warn('[player]', error));
};

let registered = false;

/**
 * Handles lock screen, steering wheel, CarPlay and Android Auto transport controls, all of which
 * arrive as the same remote events. Runs without any UI.
 */
export async function playbackService() {
  if (registered) return;
  registered = true;

  TrackPlayer.addEventListener(Event.RemotePlay, () => run(resume()));
  TrackPlayer.addEventListener(Event.RemotePause, () => run(pause()));
  TrackPlayer.addEventListener(Event.RemoteStop, () => run(pause()));
  TrackPlayer.addEventListener(Event.RemoteNext, () => run(nextSurah()));
  TrackPlayer.addEventListener(Event.RemotePrevious, () =>
    run(previousSurah()),
  );
  TrackPlayer.addEventListener(Event.RemoteSeek, event =>
    run(seekTo(event.position)),
  );

  TrackPlayer.addEventListener(Event.PlaybackActiveTrackChanged, event =>
    run(onTrackChanged(event)),
  );
  TrackPlayer.addEventListener(Event.PlaybackProgressUpdated, event =>
    run(onProgress(event)),
  );
  TrackPlayer.addEventListener(Event.PlaybackQueueEnded, () =>
    run(onQueueEnded()),
  );

  let failures = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  TrackPlayer.addEventListener(Event.PlaybackState, ({ state }) => {
    if (state === State.Playing) failures = 0;
    // Also covers pauses nobody asked for, such as unplugging the car.
    if (state === State.Paused) run(savePosition());
  });

  // Signal was lost for longer than the buffer lasted: keep trying to pick up where it stopped.
  TrackPlayer.addEventListener(Event.PlaybackError, () => {
    const delay =
      RETRY_DELAYS_S[Math.min(failures, RETRY_DELAYS_S.length - 1)]!;
    failures += 1;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => run(retryIfWanted()), delay * 1000);
  });
}

async function retryIfWanted() {
  if (await TrackPlayer.getPlayWhenReady()) await TrackPlayer.retry();
}
