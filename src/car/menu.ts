import {
  getChapter,
  getChapters,
  getRecitation,
  getRecitations,
  getTranslationAudio,
  getTranslationAudioById,
  getTranslationStations,
} from '../api/catalog';
import type { Recitation } from '../api/types';
import {
  downloadedSurahs,
  downloads,
  loadDownloads,
} from '../offline/downloads';
import {
  downloadedTranslationSurahs,
  loadTranslationDownloads,
  translationDownloads,
} from '../offline/translationDownloads';
import {
  playAyah,
  playFrom,
  playStation,
  playSurah,
  playTranslation,
  recitationFor,
  resume,
} from '../player/playback';
import { loadResumePoint } from '../player/resumeStore';
import { bookmarks, loadBookmarks } from '../storage/bookmarks';
import { favourites, loadFavourites } from '../storage/favourites';
import {
  ayahPlayId,
  parseAyahPlayId,
  parsePlayId,
  parseReciterId,
  parseSurahId,
  parseStationId,
  parseSurahPlayId,
  parseTranslationAudioId,
  parseTranslationPlayId,
  playId,
  reciterId,
  surahId,
  stationId,
  surahPlayId,
  translationAudioId,
  translationPlayId,
} from './mediaId';
import { findMatches } from './search';

/**
 * The car menus, independent of platform. CarPlay turns these into ListTemplates and Android Auto
 * into its browse tree. Every path to audio is at most three taps from Home:
 *
 *   Home -> Surahs -> Surah -> Reciter
 *   Home -> Reciters -> Reciter -> Surah
 *   Home -> Bookmarks -> Ayah or Surah
 *   Home -> Translation audio -> Translator -> Surah
 *   Home -> Translation audio -> Live station
 *   Home -> Resume
 */
export interface MenuItem {
  id: string;
  title: string;
  subtitle?: string;
  /** Plays when tapped. Otherwise opens another list. */
  playable: boolean;
  /** Section heading. Items in a section are always next to each other. */
  group?: string;
}

/** The car's two tabs, as on the phone. */
export const TABS = [
  { id: 'quran', title: 'Quran' },
  { id: 'bookmarks', title: 'Bookmarks' },
] as const;

export async function getMenu(id: string): Promise<MenuItem[]> {
  if (id === 'root')
    return TABS.map(tab => ({ id: tab.id, title: tab.title, playable: false }));
  if (id === 'quran') return quranTab();
  if (id === 'recent') return resumeItem();
  if (id === 'surahs') return allSurahs();
  if (id === 'reciters') return allReciters();
  if (id === 'bookmarks') return bookmarked();
  if (id === 'downloads') return downloadedReciters();
  if (id === 'stations') return translationAudioMenu();
  if (id.startsWith('search/'))
    return searchResults(id.slice('search/'.length));
  const surah = parseSurahId(id);
  if (surah !== undefined) return recitersFor(surah);
  const translated = parseTranslationAudioId(id);
  if (translated)
    return translatedSurahs(translated.audioId, translated.offline);
  const reciter = parseReciterId(id);
  if (reciter) return surahsBy(reciter.recitationId, reciter.offline);
  throw new Error(`Unknown menu ${id}`);
}

export async function play(id: string): Promise<void> {
  if (id === 'resume') {
    if (!(await resume())) throw new Error('Nothing to resume');
    return;
  }
  const translated = parseTranslationPlayId(id);
  if (translated) {
    const audio = await getTranslationAudioById(translated.audioId);
    return playTranslation(audio, translated.surahId);
  }
  const stationId = parseStationId(id);
  if (stationId !== undefined) {
    const stations = await getTranslationStations();
    const chosen = stations.find(item => item.id === stationId);
    if (!chosen) throw new Error('This station is no longer available');
    return playStation(chosen);
  }
  const ayah = parseAyahPlayId(id);
  if (ayah)
    return void (await playAyah(ayah.surahId, ayah.ayah, ayah.recitationId));
  const surah = parseSurahPlayId(id);
  if (surah) return playSurah(surah.surahId, surah.recitationId);
  const point = parsePlayId(id);
  if (!point) throw new Error(`Unknown item ${id}`);
  await playFrom(point);
}

/** "Play Al-Kahf by ..." from Siri-style or Google Assistant voice commands. */
export async function playSearch(query: string): Promise<void> {
  if (!query.trim()) {
    if (await resume()) return;
  }
  const [first] = await searchResults(query);
  if (!first) throw new Error('No match');
  await play(first.id);
}

/**
 * The Quran tab: Resume, then reciters, translation audio and downloads, then every surah. A surah
 * opens its reciters, so any surah plays in two taps.
 */
async function quranTab(): Promise<MenuItem[]> {
  await Promise.all([loadDownloads(), loadTranslationDownloads()]);
  const browse = 'Reciters & translation';
  return [
    ...(await resumeItem()),
    {
      id: 'reciters',
      title: 'Reciters',
      subtitle: 'Choose a reciter, then a surah',
      playable: false,
      group: browse,
    },
    {
      id: 'stations',
      title: 'Translation audio',
      subtitle: 'Translations of the meanings, read aloud',
      playable: false,
      group: browse,
    },
    ...(Object.keys(downloads.get()).length +
      Object.keys(translationDownloads.get()).length >
    0
      ? [
          {
            id: 'downloads',
            title: 'Downloaded',
            subtitle: 'Plays without signal',
            playable: false,
            group: browse,
          },
        ]
      : []),
    ...(await allSurahs()).map(item => ({ ...item, group: 'Surahs' })),
  ];
}

async function resumeItem(): Promise<MenuItem[]> {
  const point = await loadResumePoint();
  if (!point) return [];
  try {
    const [chapter, recitation] = await Promise.all([
      getChapter(point.surahId),
      getRecitation(point.recitationId),
    ]);
    return [
      {
        id: 'resume',
        title: `Resume ${chapter.name_simple}`,
        subtitle: recitation.reciterName,
        playable: true,
        group: 'Continue listening',
      },
    ];
  } catch {
    return []; // The reciter has since been removed from the API.
  }
}

async function allSurahs(): Promise<MenuItem[]> {
  return (await getChapters()).map(chapter => ({
    id: surahId(chapter.id),
    title: `${chapter.id}. ${chapter.name_simple}`,
    subtitle: chapter.name_arabic,
    playable: false,
  }));
}

/** The usual reciter first, then favourites, then everyone who recorded this surah. */
async function recitersFor(surah: number): Promise<MenuItem[]> {
  const [recitations, usual] = await Promise.all([
    getRecitations(),
    recitationFor(surah),
    loadFavourites(),
  ]);
  const available = recitations.filter(item => item.surahIds.includes(surah));
  const row = (item: Recitation, group: string): MenuItem => ({
    id: playId(item.id, surah),
    title: item.reciterName,
    subtitle: item.recitationName,
    playable: true,
    group,
  });
  const starred = favourites
    .get()
    .flatMap(id => available.find(item => item.id === id) ?? []);
  return [
    row(usual, 'Your reciter'),
    ...starred
      .filter(item => item.id !== usual.id)
      .map(item => row(item, 'Favourites')),
    ...available.map(item => row(item, item.letter)),
  ];
}

async function allReciters(): Promise<MenuItem[]> {
  await loadFavourites();
  const recitations = await getRecitations();
  const starred = favourites
    .get()
    .flatMap(id => recitations.find(item => item.id === id) ?? []);
  return [
    ...starred.map(item => ({ ...reciterItem(item), group: 'Favourites' })),
    ...recitations.map(item => ({ ...reciterItem(item), group: item.letter })),
  ];
}

const reciterItem = (recitation: Recitation, offline = false): MenuItem => ({
  id: reciterId(recitation.id, offline),
  title: recitation.reciterName,
  subtitle: recitation.recitationName,
  playable: false,
});

async function bookmarked(): Promise<MenuItem[]> {
  await Promise.all([loadBookmarks(), loadFavourites()]);
  const [chapters, recitations, resumeItems] = await Promise.all([
    getChapters(),
    getRecitations(),
    resumeItem(),
  ]);
  const reciterName = (id?: number) =>
    recitations.find(item => item.id === id)?.reciterName;

  const ayahs = bookmarks.get().flatMap(bookmark => {
    const chapter = chapters[bookmark.surahId - 1];
    if (!chapter || bookmark.ayah === undefined) return [];
    return [
      {
        id: ayahPlayId(bookmark.surahId, bookmark.ayah, bookmark.recitationId),
        title: `${chapter.name_simple} ${chapter.id}:${bookmark.ayah}`,
        subtitle: reciterName(bookmark.recitationId) ?? chapter.name_arabic,
        playable: true,
        group: 'Ayahs',
      },
    ];
  });
  const surahs = bookmarks.get().flatMap(bookmark => {
    const chapter = chapters[bookmark.surahId - 1];
    if (!chapter || bookmark.ayah !== undefined) return [];
    return [
      {
        id: surahPlayId(bookmark.surahId, bookmark.recitationId),
        title: `${chapter.id}. ${chapter.name_simple}`,
        subtitle: reciterName(bookmark.recitationId) ?? chapter.name_arabic,
        playable: true,
        group: 'Surahs',
      },
    ];
  });
  const reciters = favourites
    .get()
    .flatMap(id => recitations.find(item => item.id === id) ?? [])
    .map(item => ({ ...reciterItem(item), group: 'Reciters' }));

  return [...resumeItems, ...ayahs, ...surahs, ...reciters];
}

const surahCount = (n: number) => `${n} ${n === 1 ? 'surah' : 'surahs'}`;

/** Reciters, then recited translations, with surahs saved on this phone. */
async function downloadedReciters(): Promise<MenuItem[]> {
  await Promise.all([loadDownloads(), loadTranslationDownloads()]);
  const recitations = await getRecitations();
  const reciters = recitations
    .filter(item => downloadedSurahs(item.id).length > 0)
    .map(item => reciterItem(item, true));
  const audioIds = Object.keys(translationDownloads.get()).map(Number);
  const audios =
    audioIds.length > 0
      ? (await getTranslationAudio()).filter(item => audioIds.includes(item.id))
      : [];
  return [
    ...reciters,
    ...audios.map(item => ({
      id: translationAudioId(item.id, true),
      title: item.name,
      subtitle: `Translation · ${surahCount(
        downloadedTranslationSurahs(item.id).length,
      )}`,
      playable: false,
    })),
  ];
}

async function surahsBy(
  recitationId: number,
  offline: boolean,
): Promise<MenuItem[]> {
  const [chapters, recitation] = await Promise.all([
    getChapters(),
    getRecitation(recitationId),
    loadDownloads(),
  ]);
  const available = offline
    ? downloadedSurahs(recitationId)
    : recitation.surahIds;
  return available.map(id => {
    const chapter = chapters[id - 1]!;
    return {
      id: playId(recitationId, id, offline),
      title: `${chapter.id}. ${chapter.name_simple}`,
      subtitle: chapter.name_arabic,
      playable: true,
    };
  });
}

async function searchResults(query: string): Promise<MenuItem[]> {
  const [chapters, recitations, last] = await Promise.all([
    getChapters(),
    getRecitations(),
    loadResumePoint(),
  ]);
  return findMatches(query, chapters, recitations, last?.recitationId).map(
    ({ chapter, recitation }) => ({
      id: playId(recitation.id, chapter.id),
      title: `${chapter.id}. ${chapter.name_simple}`,
      subtitle: recitation.reciterName,
      playable: true,
    }),
  );
}

/** Recited translations to pick a surah from, then live translation stations. */
async function translationAudioMenu(): Promise<MenuItem[]> {
  const [audios, stations] = await Promise.all([
    getTranslationAudio().catch(() => []),
    getTranslationStations().catch(() => []),
  ]);
  if (audios.length + stations.length === 0)
    throw new Error('Translation audio could not be loaded');
  return [
    ...audios.map(item => ({
      id: translationAudioId(item.id),
      title: item.name,
      subtitle: 'Choose a surah',
      playable: false,
      group: 'By surah',
    })),
    ...stations.map(item => ({
      id: stationId(item.id),
      title: item.name,
      subtitle: 'Live',
      playable: true,
      group: 'Live',
    })),
  ];
}

async function translatedSurahs(
  audioId: number,
  offline: boolean,
): Promise<MenuItem[]> {
  const [audio, chapters] = await Promise.all([
    getTranslationAudioById(audioId),
    getChapters(),
    loadTranslationDownloads(),
  ]);
  const saved = downloadedTranslationSurahs(audio.id);
  return chapters
    .filter(chapter => !offline || saved.includes(chapter.id))
    .map(chapter => ({
      id: translationPlayId(audio.id, chapter.id),
      title: `${chapter.id}. ${chapter.name_simple}`,
      subtitle:
        !offline && saved.includes(chapter.id)
          ? `Downloaded · ${chapter.name_arabic}`
          : chapter.name_arabic,
      playable: true,
    }));
}
