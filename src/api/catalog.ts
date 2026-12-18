import { everyAyah, mp3Quran, quranCom } from './http';
import {
  ayahAudioUrl,
  parseChapters,
  parseRecitations,
  parseTiming,
  parseTimingReads,
  parseTranslations,
  parseTranslationAudio,
  parseTranslationStations,
  parseVerses,
} from './parse';
import type {
  AyahTiming,
  Chapter,
  Recitation,
  Station,
  Translation,
  TranslationAudio,
  Verse,
} from './types';
import { readJson, writeJson } from '../storage/json';

const REFRESH_AFTER_MS = 24 * 60 * 60 * 1000;

interface Snapshot {
  savedAt: number;
  /** The API response body exactly as received. It is parsed again on every read. */
  body: unknown;
}

/**
 * Memory, then the last verified API response on disk, then the network. Menus therefore open
 * instantly and keep working without signal.
 */
function cached<T>(
  key: string,
  fetchBody: () => Promise<unknown>,
  parse: (body: unknown) => T,
) {
  let memory: T | undefined;
  let checkedAt = 0;
  let request: Promise<T> | undefined;

  const refresh = () => {
    request ??= (async () => {
      const body = await fetchBody();
      const value = parse(body);
      memory = value;
      checkedAt = Date.now();
      await writeJson(key, { savedAt: checkedAt, body } satisfies Snapshot);
      return value;
    })().finally(() => {
      request = undefined;
    });
    return request;
  };

  return async (): Promise<T> => {
    if (memory === undefined) {
      const snapshot = await readJson<Snapshot>(key);
      if (snapshot) {
        try {
          memory = parse(snapshot.body);
          checkedAt = snapshot.savedAt;
        } catch {
          // Damaged on disk: fall through to the network.
        }
      }
    }
    if (memory === undefined) return refresh();
    if (Date.now() - checkedAt > REFRESH_AFTER_MS)
      refresh().catch(() => undefined);
    return memory;
  };
}

export const getChapters: () => Promise<readonly Chapter[]> = cached(
  'api/chapters',
  async () =>
    (await quranCom.get('/chapters', { params: { language: 'en' } })).data,
  parseChapters,
);

export const getRecitations: () => Promise<readonly Recitation[]> = cached(
  'api/reciters',
  async () =>
    (await mp3Quran.get('/reciters', { params: { language: 'eng' } })).data,
  parseRecitations,
);

export async function getRecitation(id: number): Promise<Recitation> {
  const recitation = (await getRecitations()).find(item => item.id === id);
  if (!recitation) throw new Error(`Recitation ${id} is no longer available`);
  return recitation;
}

export async function getChapter(id: number): Promise<Chapter> {
  const chapter = (await getChapters())[id - 1];
  if (!chapter) throw new Error(`No chapter ${id}`);
  return chapter;
}

export const getTranslations: () => Promise<readonly Translation[]> = cached(
  'api/translations',
  async () => (await quranCom.get('/resources/translations')).data,
  parseTranslations,
);

/** Live translation stations, in English names. */
export const getTranslationStations: () => Promise<readonly Station[]> = cached(
  'api/radios',
  async () =>
    (await mp3Quran.get('/radios', { params: { language: 'eng' } })).data,
  parseTranslationStations,
);

const getEveryAyahCatalogue: () => Promise<unknown> = cached(
  'api/everyayah',
  async () =>
    (await everyAyah.get('/recitations.js', { responseType: 'json' })).data,
  body => {
    if (typeof body === 'string') return JSON.parse(body) as unknown; // Served as JavaScript.
    return body;
  },
);

/** Recited translations on EveryAyah, checked against Quran.com's ayah counts. */
export async function getTranslationAudio(): Promise<
  readonly TranslationAudio[]
> {
  const [body, chapters] = await Promise.all([
    getEveryAyahCatalogue(),
    getChapters(),
  ]);
  return parseTranslationAudio(body, chapters);
}

const bismillahChecks = new Map<string, Promise<boolean>>();

/**
 * Whether EveryAyah has the Bismillah recorded for this translation and surah: only some
 * translations do. Asked once per file; a failed check is asked again next time.
 */
export function hasBismillahAudio(audio: TranslationAudio, surahId: number) {
  const url = ayahAudioUrl(audio, surahId, 0);
  let check = bismillahChecks.get(url);
  if (!check) {
    check = fetch(url, { method: 'HEAD' }).then(
      response => {
        if (!response.ok && response.status !== 404)
          bismillahChecks.delete(url);
        return response.ok;
      },
      () => {
        bismillahChecks.delete(url);
        return false;
      },
    );
    bismillahChecks.set(url, check);
  }
  return check;
}

/**
 * Whose Bismillah recording to play for this surah: this translation's own if it has one, otherwise
 * the first other translation that recorded it, otherwise undefined.
 */
export async function bismillahSource(
  audio: TranslationAudio,
  surahId: number,
): Promise<TranslationAudio | undefined> {
  if (await hasBismillahAudio(audio, surahId)) return audio;
  const others = (await getTranslationAudio().catch(() => [])).filter(
    other => other.id !== audio.id,
  );
  for (const other of others)
    if (await hasBismillahAudio(other, surahId)) return other;
  return undefined;
}

export async function getTranslationAudioById(id: number) {
  const audio = (await getTranslationAudio()).find(item => item.id === id);
  if (!audio) throw new Error('This translation audio is no longer available');
  return audio;
}

const VERSES_PER_PAGE = 50;
const verses = new Map<string, Promise<readonly Verse[]>>();

/** Every ayah of a surah with the given translations. Kept on disk once loaded, for offline use. */
export function getVerses(
  chapterId: number,
  translationIds: readonly number[],
) {
  const ids = [...translationIds].sort((a, b) => a - b);
  const key = `api/verses/${chapterId}/${ids.join(',')}`;
  let request = verses.get(key);
  if (!request) {
    request = loadVerses(key, chapterId, ids);
    request.catch(() => verses.delete(key));
    verses.set(key, request);
  }
  return request;
}

async function loadVerses(
  key: string,
  chapterId: number,
  ids: readonly number[],
) {
  const chapter = await getChapter(chapterId);
  const saved = await readJson<unknown[]>(key);
  if (saved) {
    try {
      return parseVerses(saved, chapter, ids);
    } catch {
      // Damaged on disk: fetch again.
    }
  }
  const pageCount = Math.ceil(chapter.verses_count / VERSES_PER_PAGE);
  const pages = await Promise.all(
    Array.from({ length: pageCount }, async (_, i) => {
      const { data } = await quranCom.get(`/verses/by_chapter/${chapterId}`, {
        params: {
          fields: 'text_uthmani',
          translations: ids.join(',') || undefined,
          per_page: VERSES_PER_PAGE,
          page: i + 1,
        },
      });
      return data as unknown;
    }),
  );
  const parsed = parseVerses(pages, chapter, ids);
  // Storage can be full (browsers allow a few MB): the text is still shown, just not kept.
  await writeJson(key, pages).catch(() => undefined);
  return parsed;
}

const getTimingReads: () => Promise<ReadonlySet<number>> = cached(
  'api/timing-reads',
  async () => (await mp3Quran.get('/ayat_timing/reads')).data,
  body => parseTimingReads(body),
);

const timings = new Map<string, Promise<readonly AyahTiming[] | undefined>>();

/**
 * Where each ayah starts in this recitation's file for this surah. Undefined when MP3Quran has no
 * timings for it, in which case an ayah can only be reached by playing the surah from the start.
 */
export function getAyahTimings(recitationId: number, surahId: number) {
  const key = `api/timing/${recitationId}/${surahId}`;
  let request = timings.get(key);
  if (!request) {
    request = (async () => {
      if (!(await getTimingReads()).has(recitationId)) return undefined;
      const chapter = await getChapter(surahId);
      const saved = await readJson<unknown>(key);
      const fromDisk =
        saved === undefined ? undefined : parseTiming(saved, chapter);
      if (fromDisk) return fromDisk;
      const { data } = await mp3Quran.get('/ayat_timing', {
        params: { surah: surahId, read: recitationId },
      });
      const parsed = parseTiming(data, chapter);
      if (parsed) await writeJson(key, data).catch(() => undefined);
      return parsed;
    })();
    request.catch(() => timings.delete(key));
    timings.set(key, request);
  }
  return request;
}
