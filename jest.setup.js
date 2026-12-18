/* eslint-env jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('react-native-fs', () => ({
  LibraryDirectoryPath: '/library',
  DocumentDirectoryPath: '/documents',
  exists: jest.fn(async () => true),
  mkdir: jest.fn(async () => undefined),
  moveFile: jest.fn(async () => undefined),
  unlink: jest.fn(async () => undefined),
  stopDownload: jest.fn(),
  downloadFile: jest.fn(({ begin }) => {
    begin({ contentLength: 10 });
    return { jobId: 1, promise: Promise.resolve({ statusCode: 200, bytesWritten: 10 }) };
  }),
}));

jest.mock('react-native-track-player', () => {
  const call = () => jest.fn(async () => undefined);
  return {
    __esModule: true,
    default: {
      setupPlayer: call(),
      updateOptions: call(),
      reset: call(),
      add: call(),
      skip: call(),
      play: call(),
      pause: call(),
      seekTo: call(),
      skipToNext: call(),
      skipToPrevious: call(),
      getActiveTrackIndex: jest.fn(async () => 0),
      getActiveTrack: jest.fn(async () => undefined),
      getProgress: jest.fn(async () => ({ position: 0, duration: 0, buffered: 0 })),
    },
    AndroidAudioContentType: {},
    AppKilledPlaybackBehavior: {},
    Capability: {},
    IOSCategory: {},
    IOSCategoryMode: {},
  };
});
