/**
 * Checks the real APIs against the app's own parsing, search and URL code:
 *   npm run check:apis
 */
import {
  audioUrl,
  parseChapters,
  parseRecitations,
  parseTiming,
  parseTimingReads,
  parseTranslations,
  parseTranslationAudio,
  ayahAudioUrl,
  parseVerses,
} from '../src/api/parse';
import { findMatches } from '../src/car/search';

const getJson = async (url: string) => (await fetch(url)).json();

it('matches the live APIs', async () => {
  const chapters = parseChapters(
    await getJson('https://api.quran.com/api/v4/chapters?language=en'),
  );
  const recitations = parseRecitations(
    await getJson('https://mp3quran.net/api/v3/reciters?language=eng'),
  );
  console.log(`${chapters.length} chapters, ${recitations.length} recitations`);

  // Every chapter can be asked for by its own name, with and without punctuation.
  const misheard = chapters.filter(chapter =>
    [chapter.name_simple, chapter.name_simple.replace(/[^A-Za-z]+/g, ' ')].some(
      name =>
        findMatches(`surah ${name}`, chapters, recitations)[0]?.chapter.id !==
        chapter.id,
    ),
  );
  expect(misheard.map(chapter => chapter.name_simple)).toEqual([]);

  // Audio exists and can be seeked, for a spread of recitations.
  const step = Math.ceil(recitations.length / 12);
  const problems: string[] = [];
  for (const recitation of recitations.filter((_, i) => i % step === 0)) {
    const url = audioUrl(
      recitation,
      recitation.surahIds[recitation.surahIds.length - 1]!,
    );
    const response = await fetch(url, { method: 'HEAD' });
    if (!response.ok || response.headers.get('accept-ranges') !== 'bytes') {
      problems.push(`${response.status} ${url}`);
    }
  }
  expect(problems).toEqual([]);

  // Translations, and every ayah of the longest surah with two of them.
  const translations = parseTranslations(
    await getJson('https://api.quran.com/api/v4/resources/translations'),
  );
  const two = translations.slice(0, 2).map(item => item.id);
  const longest = chapters[1]!;
  const pages = await Promise.all(
    [1, 2, 3, 4, 5, 6].map(page =>
      getJson(
        `https://api.quran.com/api/v4/verses/by_chapter/2?fields=text_uthmani&per_page=50&page=${page}&translations=${two}`,
      ),
    ),
  );
  expect(parseVerses(pages, longest, two)).toHaveLength(longest.verses_count);

  // Timing ids are recitation ids, and the timings cover every ayah.
  const reads = parseTimingReads(
    await getJson('https://mp3quran.net/api/v3/ayat_timing/reads'),
  );
  const timed = recitations.filter(item => reads.has(item.id));
  console.log(
    `${translations.length} translations, ${timed.length} recitations with timings`,
  );
  expect(timed.length).toBeGreaterThan(0);
  const sample = timed[0]!;
  const timing = parseTiming(
    await getJson(
      `https://mp3quran.net/api/v3/ayat_timing?surah=2&read=${sample.id}`,
    ),
    longest,
  );
  expect(timing?.length).toBeGreaterThanOrEqual(longest.verses_count);

  // EveryAyah: counts agree with Quran.com, and the last ayah of a long surah exists for each.
  const catalogue = JSON.parse(
    await (await fetch('https://everyayah.com/data/recitations.js')).text(),
  );
  const audios = parseTranslationAudio(catalogue, chapters);
  console.log(
    `${audios.length} EveryAyah translations: ${audios
      .map(a => a.name)
      .join('; ')}`,
  );
  expect(audios.length).toBeGreaterThan(0);
  for (const audio of audios) {
    const response = await fetch(ayahAudioUrl(audio, 2, 286), {
      method: 'HEAD',
    });
    expect([audio.name, response.status]).toEqual([audio.name, 200]);
  }
}, 240_000);
