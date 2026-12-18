import type {
  AyahTiming,
  Chapter,
  Recitation,
  Translation,
  Verse,
  Station,
  TranslationAudio,
} from './types';

/**
 * Responses are checked before use and rejected as a whole if anything is off. The app would rather
 * show an error than incomplete or mislabelled Quran data. Text is never altered.
 */

const SURAH_COUNT = 114;

export class InvalidApiDataError extends Error {
  constructor(source: string, detail: string) {
    super(`Unexpected data from ${source}: ${detail}`);
    this.name = 'InvalidApiDataError';
  }
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;
const isId = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) > 0;

export function parseChapters(body: unknown): readonly Chapter[] {
  const fail = (detail: string) =>
    new InvalidApiDataError('Quran.com /chapters', detail);
  const list = isObject(body) ? body.chapters : undefined;
  if (!Array.isArray(list)) throw fail('no chapter list');
  if (list.length !== SURAH_COUNT) throw fail(`${list.length} chapters`);

  return Object.freeze(
    list.map((raw: unknown, index) => {
      if (
        !isObject(raw) ||
        raw.id !== index + 1 ||
        !isText(raw.name_simple) ||
        !isText(raw.name_arabic) ||
        !isId(raw.verses_count) ||
        typeof raw.bismillah_pre !== 'boolean'
      ) {
        throw fail(`malformed chapter at position ${index + 1}`);
      }
      return Object.freeze({
        id: raw.id as number,
        name_simple: raw.name_simple,
        name_arabic: raw.name_arabic,
        verses_count: raw.verses_count,
        bismillah_pre: raw.bismillah_pre,
      });
    }),
  );
}

export function parseRecitations(body: unknown): readonly Recitation[] {
  const fail = (detail: string) =>
    new InvalidApiDataError('MP3Quran /reciters', detail);
  const list = isObject(body) ? body.reciters : undefined;
  if (!Array.isArray(list) || list.length === 0) throw fail('no reciter list');

  const recitations = list.flatMap((raw: unknown) => {
    if (
      !isObject(raw) ||
      !isId(raw.id) ||
      !isText(raw.name) ||
      !Array.isArray(raw.moshaf)
    ) {
      throw fail('malformed reciter');
    }
    const { id: reciterId, name: reciterName } = raw;
    const letter = isText(raw.letter) ? raw.letter : '';
    return raw.moshaf.map((moshaf: unknown): Recitation => {
      if (
        !isObject(moshaf) ||
        !isId(moshaf.id) ||
        !isText(moshaf.name) ||
        !isText(moshaf.server) ||
        !isText(moshaf.surah_list)
      ) {
        throw fail(`malformed recitation for reciter ${reciterId}`);
      }
      if (!isTrustedServer(moshaf.server))
        throw fail(`unexpected host ${moshaf.server}`);
      const surahIds = moshaf.surah_list.split(',').map(Number);
      if (!surahIds.every(id => isId(id) && id <= SURAH_COUNT)) {
        throw fail(`bad surah list for recitation ${moshaf.id}`);
      }
      return Object.freeze({
        id: moshaf.id,
        reciterId,
        reciterName,
        letter,
        recitationName: moshaf.name,
        server: moshaf.server,
        surahIds: Object.freeze(surahIds),
      });
    });
  });
  recitations.sort(
    (a, b) =>
      a.letter.localeCompare(b.letter) ||
      a.reciterName.localeCompare(b.reciterName),
  );
  return Object.freeze(recitations);
}

/** Audio may only come from MP3Quran itself, over HTTPS. */
export function isTrustedServer(server: string): boolean {
  return /^https:\/\/([a-z0-9-]+\.)*mp3quran\.net\//i.test(server);
}

/** MP3Quran file naming: `<server>/<three digit surah number>.mp3`. */
export const surahFileName = (surahId: number) =>
  `${String(surahId).padStart(3, '0')}.mp3`;

export function audioUrl(recitation: Recitation, surahId: number): string {
  if (!recitation.surahIds.includes(surahId)) {
    throw new Error(
      `Recitation ${recitation.id} has no recording of surah ${surahId}`,
    );
  }
  return recitation.server.replace(/\/*$/, '/') + surahFileName(surahId);
}

export function parseTranslations(body: unknown): readonly Translation[] {
  const fail = (detail: string) =>
    new InvalidApiDataError('Quran.com /translations', detail);
  const list = isObject(body) ? body.translations : undefined;
  if (!Array.isArray(list) || list.length === 0)
    throw fail('no translation list');
  const translations = list.map((raw: unknown) => {
    if (
      !isObject(raw) ||
      !isId(raw.id) ||
      !isText(raw.name) ||
      !isText(raw.language_name)
    ) {
      throw fail('malformed translation');
    }
    return Object.freeze({
      id: raw.id,
      name: raw.name,
      author: isText(raw.author_name) ? raw.author_name : raw.name,
      language: raw.language_name,
    });
  });
  translations.sort(
    (a, b) =>
      a.language.localeCompare(b.language) || a.name.localeCompare(b.name),
  );
  return Object.freeze(translations);
}

/**
 * Pages of `/verses/by_chapter`, in order. Must hold every ayah of the chapter exactly once, and
 * every requested translation for each ayah.
 */
export function parseVerses(
  pages: readonly unknown[],
  chapter: Chapter,
  translationIds: readonly number[],
): readonly Verse[] {
  const fail = (detail: string) =>
    new InvalidApiDataError(
      `Quran.com /verses/by_chapter/${chapter.id}`,
      detail,
    );
  const list = pages.flatMap(page => {
    const verses = isObject(page) ? page.verses : undefined;
    if (!Array.isArray(verses)) throw fail('no verse list');
    return verses as unknown[];
  });
  if (list.length !== chapter.verses_count) {
    throw fail(`${list.length} ayahs instead of ${chapter.verses_count}`);
  }
  return Object.freeze(
    list.map((raw, index) => {
      if (
        !isObject(raw) ||
        raw.verse_number !== index + 1 ||
        !isText(raw.text_uthmani)
      ) {
        throw fail(`malformed ayah at position ${index + 1}`);
      }
      const given = Array.isArray(raw.translations)
        ? (raw.translations as unknown[])
        : [];
      const translations = translationIds.map(translationId => {
        const match = given.find(
          item => isObject(item) && item.resource_id === translationId,
        );
        if (!isObject(match) || !isText(match.text)) {
          throw fail(
            `translation ${translationId} missing for ayah ${index + 1}`,
          );
        }
        return Object.freeze({ translationId, text: match.text });
      });
      return Object.freeze({
        number: index + 1,
        text: raw.text_uthmani,
        translations: Object.freeze(translations),
      });
    }),
  );
}

/** Ids of recitations that MP3Quran has ayah timings for. They are the recitation (moshaf) ids. */
export function parseTimingReads(body: unknown): ReadonlySet<number> {
  if (!Array.isArray(body))
    throw new InvalidApiDataError('MP3Quran /ayat_timing/reads', 'no list');
  return new Set(
    body.flatMap(raw => (isObject(raw) && isId(raw.id) ? [raw.id] : [])),
  );
}

/** Timings for one surah, or undefined if they are missing or do not cover every ayah. */
export function parseTiming(
  body: unknown,
  chapter: Chapter,
): readonly AyahTiming[] | undefined {
  if (!Array.isArray(body)) return undefined;
  const timings = body.flatMap(raw =>
    isObject(raw) &&
    Number.isInteger(raw.ayah) &&
    typeof raw.start_time === 'number' &&
    raw.start_time >= 0
      ? [
          Object.freeze({
            ayah: raw.ayah as number,
            start: raw.start_time / 1000,
          }),
        ]
      : [],
  );
  for (let ayah = 1; ayah <= chapter.verses_count; ayah++) {
    if (!timings.some(timing => timing.ayah === ayah)) return undefined;
  }
  return Object.freeze(timings.sort((a, b) => a.ayah - b.ayah));
}

/**
 * Translation text for display. Quran.com marks footnote references as `<sup foot_note=…>1</sup>`;
 * those markers and any other markup are left out. The words are not changed.
 */
export const readableTranslation = (text: string) =>
  text
    .replace(/<sup\b[^>]*>.*?<\/sup>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();

/** MP3Quran streams its radio stations from its own servers and from qurango.net. */
export function isTrustedStream(url: string): boolean {
  return /^https:\/\/([a-z0-9-]+\.)*(mp3quran\.net|qurango\.net)\//i.test(url);
}

/**
 * The translation stations among MP3Quran's radios. MP3Quran keeps them on stream paths that
 * contain "translation", which is steadier than matching the display names.
 */
export function parseTranslationStations(body: unknown): readonly Station[] {
  const fail = (detail: string) =>
    new InvalidApiDataError('MP3Quran /radios', detail);
  const list = isObject(body) ? body.radios : undefined;
  if (!Array.isArray(list)) throw fail('no radio list');
  const stations = list.flatMap((raw): Station[] => {
    if (!isObject(raw) || !isId(raw.id)) return [];
    const { name, url } = raw;
    if (typeof name !== 'string' || typeof url !== 'string') return [];
    if (!/\/radio\/[^/]*translation/i.test(url) || !isTrustedStream(url))
      return [];
    return [Object.freeze({ id: raw.id, name, url })];
  });
  return Object.freeze(
    stations.sort((a, b) => a.name.localeCompare(b.name, 'en')),
  );
}

export const EVERYAYAH_FILES = 'https://everyayah.com/data';

/**
 * Folders that hold recited translations, as opposed to Arabic recitations. "MultiLanguage" folders
 * recite the Arabic followed by a translation.
 */
const TRANSLATION_FOLDER =
  /^(English|translations|MultiLanguage)\/[A-Za-z0-9_\-/]+$/;

/**
 * EveryAyah's recitations.js: { ayahCount: number[114], "<key>": { subfolder, name }, ... }.
 * Its ayah counts must match Quran.com's, or file numbers could point at the wrong ayah.
 */
export function parseTranslationAudio(
  body: unknown,
  chapters: readonly Chapter[],
): readonly TranslationAudio[] {
  const fail = (detail: string) =>
    new InvalidApiDataError('EveryAyah recitations.js', detail);
  if (!isObject(body)) throw fail('not an object');
  const counts = body.ayahCount;
  if (!Array.isArray(counts) || counts.length !== SURAH_COUNT)
    throw fail('no ayah counts');
  chapters.forEach((chapter, index) => {
    if (counts[index] !== chapter.verses_count)
      throw fail(`ayah count for surah ${chapter.id} differs from Quran.com`);
  });
  const found: TranslationAudio[] = [];
  for (const [key, raw] of Object.entries(body)) {
    if (key === 'ayahCount' || !isObject(raw)) continue;
    const id = Number(key);
    const { name, subfolder } = raw;
    if (!isId(id) || typeof name !== 'string' || typeof subfolder !== 'string')
      continue;
    if (!TRANSLATION_FOLDER.test(subfolder) || subfolder.includes('..'))
      continue;
    found.push(Object.freeze({ id, name, subfolder }));
  }
  return Object.freeze(
    found.sort((a, b) => a.name.localeCompare(b.name, 'en')),
  );
}

const pad3 = (n: number) => String(n).padStart(3, '0');

/**
 * EveryAyah file naming: `<subfolder>/<surah 3 digits><ayah 3 digits>.mp3`. Ayah 0 is the
 * Bismillah, which only some translations have recorded.
 */
export const ayahAudioUrl = (
  audio: TranslationAudio,
  surahId: number,
  ayah: number,
) => `${EVERYAYAH_FILES}/${audio.subfolder}/${pad3(surahId)}${pad3(ayah)}.mp3`;
