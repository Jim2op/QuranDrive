import { bismillahSource, getChapter } from '../api/catalog';
import { ayahAudioUrl } from '../api/parse';
import type { TranslationAudio } from '../api/types';
import { readJson, writeJson } from '../storage/json';
import { observable } from '../storage/observable';
import {
  hasAyah,
  localAyahUrls,
  removeAyahs,
  saveAyah,
  stopSaving,
} from './ayahStore';

/**
 * Recited translations kept for offline listening, a whole surah at a time. EveryAyah has one file
 * per ayah, so a surah counts as downloaded only once every ayah Quran.com lists for it is saved,
 * and the Bismillah too when Quran.com says the surah opens with it and EveryAyah has it recorded.
 */
const KEY = 'translationDownloads';
/**
 * When a translation has no Bismillah recording, another translator's is saved in its place.
 * `<audioId>/<surahId>` to that translator's id, so playback can say whose voice it is.
 */
const BISMILLAH_KEY = 'translationBismillahFrom';
let bismillahFrom: Record<string, number> = {};
const bismillahLoading = readJson<Record<string, number>>(BISMILLAH_KEY).then(
  saved => {
    bismillahFrom = saved ?? {};
  },
);

/** Who recorded the saved Bismillah for this surah, if not the translation's own reciter. */
export async function savedBismillahFrom(audioId: number, surahId: number) {
  await bismillahLoading;
  return bismillahFrom[`${audioId}/${surahId}`];
}

async function setBismillahFrom(
  audioId: number,
  surahId: number,
  sourceId: number | undefined,
) {
  await bismillahLoading;
  const key = `${audioId}/${surahId}`;
  if (sourceId === undefined || sourceId === audioId) delete bismillahFrom[key];
  else bismillahFrom[key] = sourceId;
  await writeJson(BISMILLAH_KEY, bismillahFrom);
}
/** Ayahs fetched at once. */
const PARALLEL = 4;

/** Translation audio id to downloaded surah ids, in order. */
type Index = Readonly<Record<string, readonly number[]>>;

export const translationDownloads = observable<Index>({});

export interface ActiveTranslationDownload {
  readonly audioId: number;
  readonly surahId: number;
  /** Ayahs saved so far in this surah, and how many it has. */
  readonly done: number;
  readonly total: number;
  /** Surahs still to fetch, including this one. */
  readonly remaining: number;
}
export const activeTranslationDownload = observable<
  ActiveTranslationDownload | undefined
>(undefined);

const loading = readJson<Index>(KEY).then(async saved => {
  if (!saved) return;
  // Trust what is stored, not the index. Playback checks every ayah again and streams any missing.
  const entries = await Promise.all(
    Object.entries(saved).map(async ([id, surahIds]) => {
      const found = await Promise.all(
        surahIds.map(surahId =>
          hasAyah(Number(id), surahId, 1).catch(() => false),
        ),
      );
      return [id, surahIds.filter((_, i) => found[i])] as const;
    }),
  );
  translationDownloads.set(
    Object.fromEntries(entries.filter(([, surahIds]) => surahIds.length > 0)),
  );
});

export const loadTranslationDownloads = () => loading;

export const downloadedTranslationSurahs = (
  audioId: number,
): readonly number[] => translationDownloads.get()[audioId] ?? [];

async function setDownloaded(audioId: number, surahIds: readonly number[]) {
  const next: Record<string, readonly number[]> = {
    ...translationDownloads.get(),
    [audioId]: surahIds,
  };
  if (surahIds.length === 0) delete next[audioId];
  translationDownloads.set(next);
  await writeJson(KEY, translationDownloads.get());
}

interface Job {
  audio: TranslationAudio;
  surahId: number;
}
let jobs: Job[] = [];
let working = false;

const isQueued = (audioId: number, surahId: number) =>
  jobs.some(job => job.audio.id === audioId && job.surahId === surahId);

/** Downloads surahs one at a time, in order, while the app is running. Rejects on the first failure. */
export async function downloadTranslation(
  audio: TranslationAudio,
  surahIds: readonly number[],
) {
  await loading;
  const have = downloadedTranslationSurahs(audio.id);
  const wanted = surahIds.filter(
    surahId => !have.includes(surahId) && !isQueued(audio.id, surahId),
  );
  jobs.push(...wanted.map(surahId => ({ audio, surahId })));
  if (working) return;

  working = true;
  try {
    while (jobs[0]) {
      const job = jobs[0];
      await fetchSurah(job);
      jobs = jobs.filter(other => other !== job);
    }
  } finally {
    jobs = [];
    working = false;
    activeTranslationDownload.set(undefined);
  }
}

export function cancelTranslationDownloads() {
  jobs = [];
  stopSaving();
}

async function fetchSurah(job: Job) {
  const { audio, surahId } = job;
  const chapter = await getChapter(surahId);
  const source = chapter.bismillah_pre
    ? await bismillahSource(audio, surahId)
    : undefined;
  const ayahs = [...(source ? [0] : []), ...allAyahs(chapter.verses_count)];
  const total = ayahs.length;
  let done = 0;
  const report = () =>
    activeTranslationDownload.set({
      audioId: audio.id,
      surahId,
      done,
      total,
      remaining: jobs.length,
    });
  report();

  let next = 0;
  const worker = async () => {
    while (next < total) {
      const ayah = ayahs[next++]!;
      if (!jobs.includes(job)) throw new Error('Download cancelled');
      if (!(await hasAyah(audio.id, surahId, ayah)))
        await saveAyah(
          audio.id,
          surahId,
          ayah,
          ayahAudioUrl(ayah === 0 ? source! : audio, surahId, ayah),
        );
      done++;
      report();
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  if (!jobs.includes(job)) throw new Error('Download cancelled');

  await setBismillahFrom(audio.id, surahId, source?.id);
  await setDownloaded(
    audio.id,
    [...downloadedTranslationSurahs(audio.id), surahId].sort((a, b) => a - b),
  );
}

export async function deleteTranslationDownload(
  audioId: number,
  surahId: number,
) {
  await loading;
  const { verses_count } = await getChapter(surahId);
  await setDownloaded(
    audioId,
    downloadedTranslationSurahs(audioId).filter(id => id !== surahId),
  );
  await removeAyahs(audioId, surahId, [0, ...allAyahs(verses_count)]);
  await setBismillahFrom(audioId, surahId, undefined);
}

const allAyahs = (count: number) =>
  Array.from({ length: count }, (_, i) => i + 1);

/**
 * Where to play each of these ayahs (0 is the Bismillah) from: the saved copy if there is one,
 * otherwise undefined (stream it). Only looks when the surah was downloaded.
 */
export async function savedAyahUrls(
  audioId: number,
  surahId: number,
  ayahs: readonly number[],
): Promise<readonly (string | undefined)[]> {
  await loading;
  if (!downloadedTranslationSurahs(audioId).includes(surahId)) return [];
  return localAyahUrls(audioId, surahId, ayahs).catch(() => []);
}
