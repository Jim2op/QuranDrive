import {
  audioUrl,
  isTrustedServer,
  parseChapters,
  parseRecitations,
  parseTiming,
  parseTranslationAudio,
  parseTranslationStations,
  ayahAudioUrl,
  parseVerses,
  readableTranslation,
} from '../src/api/parse';
import { chaptersBody, recitersBody } from './fixtures';

describe('chapters', () => {
  it('keeps API text exactly and cannot be modified', () => {
    const chapters = parseChapters(chaptersBody);
    expect(chapters).toHaveLength(114);
    expect(chapters[0]).toEqual(chaptersBody.chapters[0]);
    expect(Object.isFrozen(chapters) && Object.isFrozen(chapters[0])).toBe(
      true,
    );
  });

  it('rejects missing, reordered or blank chapters', () => {
    const { chapters } = chaptersBody;
    expect(() => parseChapters({ chapters: chapters.slice(1) })).toThrow(
      '113 chapters',
    );
    expect(() => parseChapters({ chapters: [...chapters].reverse() })).toThrow(
      'malformed',
    );
    expect(() =>
      parseChapters({
        chapters: [{ ...chapters[0], name_arabic: '' }, ...chapters.slice(1)],
      }),
    ).toThrow('malformed');
    expect(() => parseChapters('<html>')).toThrow('no chapter list');
  });
});

describe('recitations', () => {
  it('gives every recitation its own row, in order', () => {
    const recitations = parseRecitations(recitersBody);
    expect(recitations.map(item => item.id)).toEqual([10, 11, 20]);
    expect(recitations[2]?.surahIds).toEqual([1, 3, 114]);
  });

  it('builds audio URLs only for surahs that were recorded', () => {
    const partial = parseRecitations(recitersBody)[2]!;
    expect(audioUrl(partial, 3)).toBe(
      'https://server.mp3quran.net/r20/003.mp3',
    );
    expect(() => audioUrl(partial, 2)).toThrow('no recording');
  });

  it('accepts audio from MP3Quran over HTTPS only', () => {
    expect(isTrustedServer('https://cdn.mp3quran.net/audio/x/')).toBe(true);
    expect(isTrustedServer('http://cdn.mp3quran.net/audio/x/')).toBe(false);
    expect(isTrustedServer('https://mp3quran.net.example.com/x/')).toBe(false);
    expect(isTrustedServer('https://notmp3quran.net/x/')).toBe(false);
  });
});

describe('verses and translations', () => {
  const chapter = {
    id: 9,
    name_simple: 'x',
    name_arabic: 'y',
    verses_count: 3,
    bismillah_pre: true,
  };
  const page = (numbers: number[], translations = [7]) => ({
    verses: numbers.map(n => ({
      verse_number: n,
      text_uthmani: `arabic ${n}`,
      translations: translations.map(id => ({
        resource_id: id,
        text: `t${id} ${n}`,
      })),
    })),
  });

  it('joins pages and keeps each requested translation', () => {
    const verses = parseVerses([page([1, 2]), page([3])], chapter, [7]);
    expect(verses.map(verse => verse.text)).toEqual([
      'arabic 1',
      'arabic 2',
      'arabic 3',
    ]);
    expect(verses[2]?.translations).toEqual([
      { translationId: 7, text: 't7 3' },
    ]);
  });

  it('rejects missing ayahs or translations', () => {
    expect(() => parseVerses([page([1, 2])], chapter, [7])).toThrow(
      '2 ayahs instead of 3',
    );
    expect(() => parseVerses([page([1, 3, 2])], chapter, [7])).toThrow(
      'malformed ayah',
    );
    expect(() => parseVerses([page([1, 2, 3])], chapter, [7, 8])).toThrow(
      'translation 8',
    );
  });

  it('shows translation text without footnote markers', () => {
    expect(
      readableTranslation('conscious of Allāh<sup foot_note=195936>1</sup> -'),
    ).toBe('conscious of Allāh -');
  });

  it('only accepts timings that cover every ayah', () => {
    const timing = (ayahs: number[]) =>
      ayahs.map(ayah => ({ ayah, start_time: ayah * 1500 }));
    expect(parseTiming(timing([0, 1, 2, 3]), chapter)?.[2]).toEqual({
      ayah: 2,
      start: 3,
    });
    expect(parseTiming(timing([0, 1, 3]), chapter)).toBeUndefined();
    expect(parseTiming([], chapter)).toBeUndefined();
  });
});

it('keeps only translation stations on MP3Quran hosts', () => {
  const stations = parseTranslationStations({
    radios: [
      {
        id: 3,
        name: 'b',
        url: 'https://backup.qurango.net/radio/translation_quran_b',
      },
      {
        id: 4,
        name: 'a',
        url: 'https://backup.qurango.net/radio/Translation_Quran_a',
      },
      {
        id: 5,
        name: 'reciter',
        url: 'https://backup.qurango.net/radio/reciter',
      },
      {
        id: 6,
        name: 'elsewhere',
        url: 'https://example.com/radio/translation_x',
      },
      {
        id: 7,
        name: 'plain',
        url: 'http://backup.qurango.net/radio/translation_y',
      },
    ],
  });
  expect(stations.map(item => item.id)).toEqual([4, 3]);
  expect(() => parseTranslationStations({})).toThrow('no radio list');
});

describe('EveryAyah translation audio', () => {
  const chapters = Array.from({ length: 114 }, (_, i) => ({
    id: i + 1,
    name_simple: 'x',
    name_arabic: 'y',
    verses_count: 3,
    bismillah_pre: true,
  }));
  const body = (counts = chapters.map(c => c.verses_count)) => ({
    ayahCount: counts,
    '1': { subfolder: 'Some_Arabic_Reciter', name: 'Arabic' },
    '2': { subfolder: 'translations/b_folder', name: 'B' },
    '3': { subfolder: 'English/a_folder', name: 'A' },
    '4': { subfolder: 'translations/../escape', name: 'Bad' },
  });

  it('keeps translation folders only, and builds ayah file URLs', () => {
    const list = parseTranslationAudio(body(), chapters);
    expect(list.map(item => item.id)).toEqual([3, 2]);
    expect(ayahAudioUrl(list[0]!, 2, 255)).toBe(
      'https://everyayah.com/data/English/a_folder/002255.mp3',
    );
  });

  it('rejects a catalogue whose ayah counts differ from Quran.com', () => {
    const counts = chapters.map(c => c.verses_count);
    counts[1] = 4;
    expect(() => parseTranslationAudio(body(counts), chapters)).toThrow(
      'surah 2 differs',
    );
  });
});
