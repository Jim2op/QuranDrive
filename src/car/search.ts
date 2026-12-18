import type { Chapter, Recitation } from '../api/types';

const MAX_RESULTS = 10;

/** Lower case, no accents or punctuation. Used for comparing only, never for display. */
const words = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ'’`]/g, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/**
 * Matches a spoken request such as "surah ya sin by <reciter>" against names from the APIs. The
 * surah is the longest chapter name found in the request (Al-Fatihah if only a reciter was named).
 * Without a reciter, the last one listened to is preferred.
 */
export function findMatches(
  query: string,
  chapters: readonly Chapter[],
  recitations: readonly Recitation[],
  preferredRecitationId?: number,
): { chapter: Chapter; recitation: Recitation }[] {
  const spoken = words(query);
  const by = spoken.indexOf('by');
  const beforeBy = by < 0 ? spoken : spoken.slice(0, by);
  const asked = new Set(spoken.slice(by + 1).filter(word => word.length > 2));

  let chapter = findChapter(beforeBy, chapters);
  // Some chapter names are also people's names. If the request gives two or more parts of a
  // reciter's name, and the chapter name is one of them, only the reciter was meant.
  if (chapter && by < 0 && !beforeBy.some(isSurahWord)) {
    const name = words(chapter.name_simple).join('');
    const isReciter = recitations.some(item => {
      const parts = words(item.reciterName).filter(word => asked.has(word));
      return parts.length > 1 && parts.includes(name);
    });
    if (isReciter) chapter = undefined;
  }

  const scored = recitations
    .filter(item => item.surahIds.includes((chapter ?? chapters[0]!).id))
    .map(recitation => ({
      recitation,
      score: words(recitation.reciterName).filter(word => asked.has(word))
        .length,
    }));
  const best = Math.max(0, ...scored.map(item => item.score));
  if (!chapter && best === 0) return [];

  return scored
    .filter(item => item.score === best)
    .sort(
      (a, b) =>
        Number(b.recitation.id === preferredRecitationId) -
        Number(a.recitation.id === preferredRecitationId),
    )
    .slice(0, MAX_RESULTS)
    .map(({ recitation }) => ({
      chapter: chapter ?? chapters[0]!,
      recitation,
    }));
}

const isSurahWord = (word: string) => /^(sura|surah|surat|chapter)$/.test(word);

function findChapter(
  spoken: string[],
  chapters: readonly Chapter[],
): Chapter | undefined {
  // "surah 36" or "chapter 36"
  const marker = spoken.findIndex(isSurahWord);
  const number = marker >= 0 ? Number(spoken[marker + 1]) : NaN;
  if (Number.isInteger(number)) return chapters[number - 1];

  let best: { chapter: Chapter; length: number } | undefined;
  for (const chapter of chapters) {
    for (const name of [chapter.name_simple, chapter.name_arabic]) {
      const full = words(name);
      // "Al-", "An-", "Ash-" and so on are often left out when speaking.
      const withoutArticle =
        full.length > 1 && /^a[a-z]{1,2}$/.test(full[0]!)
          ? full.slice(1)
          : full;
      for (const parts of [full, withoutArticle]) {
        const target = parts.join('');
        if (
          target.length > (best?.length ?? 0) &&
          includesRun(spoken, target)
        ) {
          best = { chapter, length: target.length };
        }
      }
    }
  }
  return best?.chapter;
}

/** True if neighbouring words join up to exactly `target`: "ya sin", "yasin" and "ya-sin" agree. */
function includesRun(spoken: string[], target: string): boolean {
  return spoken.some((_, start) => {
    let joined = '';
    for (const word of spoken.slice(start)) {
      joined += word;
      if (joined === target) return true;
      if (joined.length >= target.length) return false;
    }
    return false;
  });
}
