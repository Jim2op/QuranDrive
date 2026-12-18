import TrackPlayer, {
  AndroidAudioContentType,
  AppKilledPlaybackBehavior,
  Capability,
  IOSCategory,
  IOSCategoryMode,
} from 'react-native-track-player';

const MEGABYTE = 1024 * 1024;

async function setup() {
  try {
    await TrackPlayer.setupPlayer({
      // Read far ahead so that playback survives tunnels and dead zones.
      minBuffer: 120,
      maxBuffer: 600, // Android
      playBuffer: 2.5, // Android
      backBuffer: 60, // Android
      // Android: streamed audio is also kept on disk. RNTP documents kilobytes, but 4.1.2 passes
      // the value straight to ExoPlayer, which counts bytes.
      maxCacheSize: 512 * MEGABYTE,
      iosCategory: IOSCategory.Playback,
      iosCategoryMode: IOSCategoryMode.SpokenAudio,
      androidAudioContentType: AndroidAudioContentType.Speech,
      // With the speech type, recitation pauses for navigation prompts and calls instead of playing
      // quietly underneath them.
      autoHandleInterruptions: true,
    });
  } catch (error) {
    // The native player outlives a JS reload during development.
    if ((error as { code?: string }).code !== 'player_already_initialized')
      throw error;
  }

  const controls = [
    Capability.Play,
    Capability.Pause,
    Capability.SkipToNext,
    Capability.SkipToPrevious,
    Capability.SeekTo,
  ];
  await TrackPlayer.updateOptions({
    capabilities: controls,
    notificationCapabilities: controls,
    compactCapabilities: [
      Capability.SkipToPrevious,
      Capability.Play,
      Capability.SkipToNext,
    ],
    progressUpdateEventInterval: 1,
    android: {
      appKilledPlaybackBehavior: AppKilledPlaybackBehavior.ContinuePlayback,
    },
  });
}

let ready: Promise<void> | undefined;

/** Safe to call from anywhere, any number of times. */
export function ensurePlayer(): Promise<void> {
  ready ??= setup().catch(error => {
    ready = undefined;
    throw error;
  });
  return ready;
}
