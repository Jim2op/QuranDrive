/** Placeholder data in the shape of the APIs. Deliberately contains no real names. */
export const chaptersBody = {
  chapters: Array.from({ length: 114 }, (_, i) => ({
    id: i + 1,
    name_simple: `Al-Chapter${String.fromCharCode(65 + (i % 26))}${'x'.repeat(
      i / 26,
    )}`,
    name_arabic: `arabic-${i + 1}`,
    verses_count: 5,
    bismillah_pre: i !== 0 && i !== 8,
  })),
};

const all = Array.from({ length: 114 }, (_, i) => i + 1).join(',');
const moshaf = (id: number, surah_list: string) => ({
  id,
  name: `Recitation ${id}`,
  server: `https://server.mp3quran.net/r${id}/`,
  surah_list,
});

export const recitersBody = {
  reciters: [
    {
      id: 2,
      name: 'Second Reciter',
      letter: 'S',
      moshaf: [moshaf(20, '1,3,114')],
    },
    {
      id: 1,
      name: 'Alpha Beta',
      letter: 'A',
      moshaf: [moshaf(10, all), moshaf(11, all)],
    },
  ],
};
