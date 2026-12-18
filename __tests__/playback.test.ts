import { chaptersBody, recitersBody } from './fixtures';

const track = (surahId: number) => ({
  url: '',
  recitationId: 20,
  surahId,
  offline: false,
});

/** Five ayahs per chapter in the fixtures; ayah n starts at n * 10 seconds. */
const timingBody = (_surah: number) =>
  Array.from({ length: 6 }, (_, ayah) => ({
    ayah,
    start_time: ayah * 10_000,
    end_time: 0,
  }));

const radiosBody = {
  radios: [
    {
      id: 1,
      name: 'Station one',
      url: 'https://backup.qurango.net/radio/reciter_one',
    },
    {
      id: 2,
      name: 'Station two',
      url: 'https://backup.qurango.net/radio/translation_quran_two',
    },
  ],
};

const everyAyahBody = {
  ayahCount: Array.from({ length: 114 }, () => 5),
  '1': { subfolder: 'Arabic_Reciter_128kbps', name: 'Arabic only' },
  '2': { subfolder: 'translations/language_one', name: 'Translation one' },
};

/** Fresh modules and empty storage, as on a first launch. */
function launch() {
  jest.resetModules();
  const http = require('../src/api/http');
  http.quranCom.get = jest.fn(async () => ({ data: chaptersBody }));
  http.mp3Quran.get = jest.fn(async (url: string, config?: any) => {
    if (url === '/reciters') return { data: recitersBody };
    if (url === '/ayat_timing/reads') return { data: [{ id: 20 }] };
    if (url === '/ayat_timing')
      return { data: timingBody(config.params.surah) };
    if (url === '/radios') return { data: radiosBody };
    throw new Error(`Unexpected request ${url}`);
  });
  http.everyAyah.get = jest.fn(async () => ({ data: everyAyahBody }));
  // EveryAyah has the Bismillah recorded for every surah of this translation.
  globalThis.fetch = jest.fn(async (url: string) => {
    const found = /language_one\/\d{3}000\.mp3$/.test(url);
    return { ok: found, status: found ? 200 : 404 };
  }) as any;
  return {
    http,
    player: require('react-native-track-player').default,
    playback:
      require('../src/player/playback') as typeof import('../src/player/playback'),
    store:
      require('../src/player/resumeStore') as typeof import('../src/player/resumeStore'),
    menu: require('../src/car/menu') as typeof import('../src/car/menu'),
    downloads:
      require('../src/offline/downloads') as typeof import('../src/offline/downloads'),
    parse: require('../src/api/parse') as typeof import('../src/api/parse'),
    storage: require('@react-native-async-storage/async-storage'),
  };
}

it('opens on two tabs, Quran and Bookmarks', async () => {
  const { menu } = launch();
  expect((await menu.getMenu('root')).map(item => item.id)).toEqual([
    'quran',
    'bookmarks',
  ]);
  // The Quran tab: reciters and translation audio, then every surah, each opening its reciters.
  const quran = await menu.getMenu('quran');
  expect(quran.slice(0, 2).map(item => item.id)).toEqual([
    'reciters',
    'stations',
  ]);
  expect(quran.filter(item => item.group === 'Surahs')).toHaveLength(114);
  expect(quran[2]).toMatchObject({ id: 'surah/1', playable: false });
});

it('goes Home -> Surahs -> Surah -> Reciter, with only reciters that recorded it', async () => {
  const { menu, player } = launch();
  expect((await menu.getMenu('surahs'))[1]?.id).toBe('surah/2');
  const reciters = await menu.getMenu('surah/2');
  // The usual reciter first, then everyone with this surah. Recitation 20 lacks surah 2.
  expect(reciters.map(item => item.id)).toEqual([
    'play/10/2',
    'play/10/2',
    'play/11/2',
  ]);
  expect(reciters[0]?.group).toBe('Your reciter');
  await menu.play('play/11/2');
  expect(player.skip).toHaveBeenCalledWith(1, 0);
});

it('goes Home -> Reciters -> Reciter -> Surah, and queues what that reciter recorded', async () => {
  const { menu, player } = launch();
  expect((await menu.getMenu('reciters')).map(item => item.id)).toEqual([
    'reciter/10',
    'reciter/11',
    'reciter/20',
  ]);
  const surahs = await menu.getMenu('reciter/20');
  expect(surahs.map(item => item.id)).toEqual([
    'play/20/1',
    'play/20/3',
    'play/20/114',
  ]);

  await menu.play('play/20/3');
  expect(player.add.mock.calls[0][0].map((item: any) => item.surahId)).toEqual([
    1, 3, 114,
  ]);
  expect(player.skip).toHaveBeenCalledWith(1, 0);
  expect(player.play).toHaveBeenCalled();
});

it('saves the exact position, ignoring events from filling the queue', async () => {
  const first = launch();
  await first.playback.playFrom({
    recitationId: 20,
    surahId: 3,
    position: 0,
    offline: false,
  });
  // Filling the queue reports its first track before the requested one.
  await first.playback.onTrackChanged({
    lastPosition: 0,
    index: 0,
    track: track(1),
  });
  await first.playback.onTrackChanged({
    lastPosition: 0,
    index: 1,
    track: track(3),
  });
  await first.playback.onProgress({
    position: 5,
    duration: 99,
    buffered: 9,
    track: 1,
  });
  first.player.getProgress.mockResolvedValue({
    position: 1234.56,
    duration: 9999,
    buffered: 0,
  });
  await first.playback.savePosition();

  expect(JSON.parse(await first.storage.getItem('resume'))).toEqual({
    recitationId: 20,
    surahId: 3,
    position: 1234.56,
    offline: false,
  });
});

it('offers Resume first after a cold start, at the saved position', async () => {
  jest.resetModules();
  await require('@react-native-async-storage/async-storage').setItem(
    'resume',
    JSON.stringify({
      recitationId: 20,
      surahId: 114,
      position: 1234.56,
      offline: false,
    }),
  );
  const http = require('../src/api/http');
  http.quranCom.get = jest.fn(async () => ({ data: chaptersBody }));
  http.mp3Quran.get = jest.fn(async () => ({ data: recitersBody }));
  const menu = require('../src/car/menu') as typeof import('../src/car/menu');
  const player = require('react-native-track-player').default;

  const [first] = await menu.getMenu('quran');
  expect(first).toMatchObject({ id: 'resume', playable: true });
  await menu.play('resume');
  expect(player.skip).toHaveBeenCalledWith(2, 1234.56);
});

it('follows Next to the following surah', async () => {
  const { playback, store } = launch();
  await playback.playFrom({
    recitationId: 20,
    surahId: 1,
    position: 0,
    offline: false,
  });
  await playback.onTrackChanged({ lastPosition: 0, index: 0, track: track(1) });
  await playback.onTrackChanged({
    lastPosition: 50,
    index: 1,
    track: track(3),
  });
  expect(await store.loadResumePoint()).toMatchObject({
    surahId: 3,
    position: 0,
  });
});

it('plays downloads from local files and keeps that queue offline', async () => {
  const { downloads, menu, player, parse } = launch();
  const recitation = parse.parseRecitations(recitersBody)[2]!;
  await downloads.download(recitation, [3]);
  expect((await menu.getMenu('downloaded/20')).map(item => item.id)).toEqual([
    'play/20/3/offline',
  ]);
  await menu.play('play/20/3/offline');
  const queued = player.add.mock.calls[0][0];
  expect(queued).toHaveLength(1);
  expect(queued[0].url).toMatch(/^file:\/\/\/.*\/recitations\/20\/003\.mp3$/);
});

it('rejects a download that was cut short', async () => {
  const { downloads, parse } = launch();
  require('react-native-fs').downloadFile.mockImplementationOnce(
    ({ begin }: any) => {
      begin({ contentLength: 10 });
      return {
        jobId: 1,
        promise: Promise.resolve({ statusCode: 200, bytesWritten: 4 }),
      };
    },
  );
  const recitation = parse.parseRecitations(recitersBody)[2]!;
  await expect(downloads.download(recitation, [3])).rejects.toThrow(
    'incomplete',
  );
  expect(downloads.downloadedSurahs(20)).toEqual([]);
});

it('lists bookmarked ayahs, surahs and reciters in the car, and plays from the ayah', async () => {
  const { menu, player } = launch();
  const marks =
    require('../src/storage/bookmarks') as typeof import('../src/storage/bookmarks');
  const favs =
    require('../src/storage/favourites') as typeof import('../src/storage/favourites');
  await marks.toggleBookmark(3, 4, 20);
  await marks.toggleBookmark(114);
  await favs.toggleFavourite(11);

  const items = await menu.getMenu('bookmarks');
  expect(items.map(item => [item.group, item.id])).toEqual([
    ['Ayahs', 'ayah/3/4/20'],
    ['Surahs', 'surah-play/114'],
    ['Reciters', 'reciter/11'],
  ]);

  await menu.play('ayah/3/4/20');
  // Recitation 20 has timings: ayah 4 starts at 40 s. Surah 3 is second in its queue.
  expect(player.skip).toHaveBeenLastCalledWith(1, 40);

  // Bookmarking again removes it.
  await marks.toggleBookmark(3, 4);
  expect(marks.isBookmarked(3, 4)).toBe(false);
});

it('starts at the surah when a reciter has no ayah timings', async () => {
  const { playback, player } = launch();
  expect(await playback.playAyah(2, 3, 10)).toBe(false);
  expect(player.skip).toHaveBeenLastCalledWith(1, 0);
});

it('plays a live translation station without touching the surah resume point', async () => {
  const { menu, player, playback, store } = launch();
  await playback.playFrom({
    recitationId: 20,
    surahId: 3,
    position: 12,
    offline: false,
  });
  const saved = await store.loadResumePoint();

  const stations = await menu.getMenu('stations');
  expect(stations.map(item => item.id)).toEqual(['taudio/2', 'station/2']);
  await menu.play('station/2');
  const queued = player.add.mock.calls.at(-1)[0];
  expect(queued).toHaveLength(1);
  expect(queued[0]).toMatchObject({ stationId: 2, isLiveStream: true });

  // Next does nothing on a live station, and the surah resume point is unchanged.
  player.skipToNext.mockClear();
  await playback.nextSurah();
  expect(player.skipToNext).not.toHaveBeenCalled();
  expect(await store.loadResumePoint()).toEqual(saved);
});

it('plays a recited translation ayah by ayah, then moves on to the next surah', async () => {
  const { menu, player, playback, store } = launch();
  await playback.playFrom({
    recitationId: 20,
    surahId: 1,
    position: 4,
    offline: false,
  });
  const saved = await store.loadResumePoint();

  const list = await menu.getMenu('stations');
  expect(list.map(item => [item.group, item.id])).toEqual([
    ['By surah', 'taudio/2'],
    ['Live', 'station/2'],
  ]);
  expect((await menu.getMenu('taudio/2'))[17]?.id).toBe('tplay/2/18');

  await menu.play('tplay/2/18');
  const queued = player.add.mock.calls.at(-1)[0];
  // The Bismillah first, because Quran.com says this surah opens with it.
  expect(queued[0]).toMatchObject({
    ayah: 0,
    title: expect.stringContaining('Bismillah'),
  });
  expect(queued.map((track: any) => track.url)).toEqual(
    [0, 1, 2, 3, 4, 5].map(
      ayah =>
        `https://everyayah.com/data/translations/language_one/01800${ayah}.mp3`,
    ),
  );
  expect(player.skip).toHaveBeenLastCalledWith(0);

  await playback.onQueueEnded();
  expect(player.add.mock.calls.at(-1)[0][0]).toMatchObject({
    surahId: 19,
    ayah: 0,
  });

  // Previous from the first ayah goes back a surah. The recitation resume point is untouched.
  await playback.previousSurah();
  expect(player.add.mock.calls.at(-1)[0][0]).toMatchObject({ surahId: 18 });
  expect(await store.loadResumePoint()).toEqual(saved);
});

it('downloads a recited translation surah and plays it from the phone', async () => {
  const { menu, player } = launch();
  const fs = require('react-native-fs');
  const files = new Set<string>();
  fs.exists.mockImplementation(async (path: string) => files.has(path));
  fs.moveFile.mockImplementation(async (_from: string, to: string) => {
    files.add(to);
  });
  fs.unlink.mockImplementation(async (path: string) => {
    files.delete(path);
  });
  const translations =
    require('../src/offline/translationDownloads') as typeof import('../src/offline/translationDownloads');
  const audio = await require('../src/api/catalog').getTranslationAudioById(2);

  await translations.downloadTranslation(audio, [18]);
  expect(
    fs.downloadFile.mock.calls.map((call: any) => call[0].fromUrl).sort(),
  ).toEqual(
    [0, 1, 2, 3, 4, 5].map(
      ayah =>
        `https://everyayah.com/data/translations/language_one/01800${ayah}.mp3`,
    ),
  );
  expect(translations.downloadedTranslationSurahs(2)).toEqual([18]);

  // The car offers it under Downloaded, with only the saved surah.
  expect((await menu.getMenu('quran')).map(item => item.id)).toContain(
    'downloads',
  );
  expect((await menu.getMenu('downloads')).map(item => item.id)).toEqual([
    'toffline/2',
  ]);
  expect((await menu.getMenu('toffline/2')).map(item => item.id)).toEqual([
    'tplay/2/18',
  ]);

  await menu.play('tplay/2/18');
  expect(player.add.mock.calls.at(-1)[0].map((t: any) => t.url)).toEqual(
    [0, 1, 2, 3, 4, 5].map(
      ayah => `file:///library/translations/2/01800${ayah}.mp3`,
    ),
  );

  // A missing file streams instead of failing.
  files.delete('/library/translations/2/018003.mp3');
  await menu.play('tplay/2/18');
  expect(player.add.mock.calls.at(-1)[0][3].url).toBe(
    'https://everyayah.com/data/translations/language_one/018003.mp3',
  );

  await translations.deleteTranslationDownload(2, 18);
  expect(translations.downloadedTranslationSurahs(2)).toEqual([]);
  expect(files.size).toBe(0);
});

it('plays the Bismillah only where Quran.com has it and the translation recorded it', async () => {
  const { menu, player } = launch();
  const urls = () => player.add.mock.calls.at(-1)[0].map((t: any) => t.url);

  // Surah 9 is read without it.
  await menu.play('tplay/2/9');
  expect(urls()[0]).toMatch(/009001\.mp3$/);

  // A translation without the recording goes straight to ayah 1.
  (globalThis.fetch as jest.Mock).mockImplementation(async () => ({
    ok: false,
    status: 404,
  }));
  await menu.play('tplay/2/20');
  expect(urls()[0]).toMatch(/020001\.mp3$/);
});

it('skips the Bismillah when starting from a later ayah', async () => {
  const { playback, player } = launch();
  const audio = await require('../src/api/catalog').getTranslationAudioById(2);
  await playback.playTranslation(audio, 18, 3);
  expect(player.skip).toHaveBeenLastCalledWith(3);
  expect(player.add.mock.calls.at(-1)[0][3]).toMatchObject({ ayah: 3 });
});

it("borrows another translator's Bismillah when the chosen one has none, and says so", async () => {
  const { http, menu, player } = launch();
  http.everyAyah.get = jest.fn(async () => ({
    data: {
      ...everyAyahBody,
      '3': { subfolder: 'translations/language_two', name: 'Translation two' },
    },
  }));
  // Only language_two recorded it.
  (globalThis.fetch as jest.Mock).mockImplementation(async (url: string) => {
    const found = /language_two\/\d{3}000\.mp3$/.test(url);
    return { ok: found, status: found ? 200 : 404 };
  });

  await menu.play('tplay/2/18');
  const [bismillah, first] = player.add.mock.calls.at(-1)[0];
  expect(bismillah).toMatchObject({
    url: 'https://everyayah.com/data/translations/language_two/018000.mp3',
    title: expect.stringContaining('another translator'),
    artist: 'Bismillah read by Translation two',
    translationAudioId: 2,
    ayah: 0,
  });
  expect(first).toMatchObject({
    url: 'https://everyayah.com/data/translations/language_one/018001.mp3',
    artist: 'Translation one',
  });
});
