import { Platform } from 'react-native';
import RNFS from 'react-native-fs';
import { audioUrl, surahFileName } from '../api/parse';
import type { Recitation } from '../api/types';
import { readJson, writeJson } from '../storage/json';
import { observable } from '../storage/observable';

const KEY = 'downloads';

export const downloadsSupported = true;

/**
 * Library/ on iOS: Apple rejects apps that keep re-downloadable files in Documents/. Paths are
 * rebuilt on every launch because the iOS container moves when the app is updated.
 */
const ROOT = `${
  Platform.OS === 'ios' ? RNFS.LibraryDirectoryPath : RNFS.DocumentDirectoryPath
}/recitations`;

/** Recitation id to downloaded surah ids, in order. */
type Index = Readonly<Record<string, readonly number[]>>;

export const downloads = observable<Index>({});

export interface ActiveDownload {
  readonly recitationId: number;
  readonly surahId: number;
  /** 0 to 1. */
  readonly progress: number;
  /** Surahs still to fetch, including this one. */
  readonly remaining: number;
}
export const activeDownload = observable<ActiveDownload | undefined>(undefined);

const folder = (recitationId: number) => `${ROOT}/${recitationId}`;
const filePath = (recitationId: number, surahId: number) =>
  `${folder(recitationId)}/${surahFileName(surahId)}`;

const loading = readJson<Index>(KEY).then(async saved => {
  if (!saved) return;
  // Trust the disk, not the index.
  const entries = await Promise.all(
    Object.entries(saved).map(async ([id, surahIds]) => {
      const found = await Promise.all(
        surahIds.map(surahId => RNFS.exists(filePath(Number(id), surahId))),
      );
      return [id, surahIds.filter((_, i) => found[i])] as const;
    }),
  );
  downloads.set(
    Object.fromEntries(entries.filter(([, surahIds]) => surahIds.length > 0)),
  );
});

export const loadDownloads = () => loading;

export const downloadedSurahs = (recitationId: number): readonly number[] =>
  downloads.get()[recitationId] ?? [];

export const downloadedPath = (
  recitationId: number,
  surahId: number,
): string | undefined =>
  downloadedSurahs(recitationId).includes(surahId)
    ? filePath(recitationId, surahId)
    : undefined;

async function setDownloaded(
  recitationId: number,
  surahIds: readonly number[],
) {
  const next: Record<string, readonly number[]> = {
    ...downloads.get(),
    [recitationId]: surahIds,
  };
  if (surahIds.length === 0) delete next[recitationId];
  downloads.set(next);
  await writeJson(KEY, downloads.get());
}

interface Job {
  recitation: Recitation;
  surahId: number;
}
let jobs: Job[] = [];
let nativeJobId: number | undefined;
let working = false;

/** Downloads one at a time, in order, while the app is running. Rejects on the first failure. */
export async function download(
  recitation: Recitation,
  surahIds: readonly number[],
) {
  await loading;
  const wanted = surahIds.filter(
    surahId =>
      !downloadedPath(recitation.id, surahId) &&
      !jobs.some(
        job => job.recitation.id === recitation.id && job.surahId === surahId,
      ),
  );
  jobs.push(...wanted.map(surahId => ({ recitation, surahId })));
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
    activeDownload.set(undefined);
  }
}

export function cancelDownloads() {
  jobs = [];
  if (nativeJobId !== undefined) RNFS.stopDownload(nativeJobId);
}

async function fetchSurah(job: Job) {
  const { recitation, surahId } = job;
  const target = filePath(recitation.id, surahId);
  const partial = `${target}.part`;
  const report = (progress: number) =>
    activeDownload.set({
      recitationId: recitation.id,
      surahId,
      progress,
      remaining: jobs.length,
    });

  report(0);
  await RNFS.mkdir(folder(recitation.id), {
    NSURLIsExcludedFromBackupKey: true,
  });
  let expected = 0;
  const { jobId, promise } = RNFS.downloadFile({
    fromUrl: audioUrl(recitation, surahId),
    toFile: partial,
    progressInterval: 500,
    begin: ({ contentLength }) => {
      expected = contentLength;
    },
    progress: ({ bytesWritten, contentLength }) =>
      report(contentLength > 0 ? bytesWritten / contentLength : 0),
  });
  nativeJobId = jobId;

  try {
    const { statusCode, bytesWritten } = await promise;
    if (!jobs.includes(job)) throw new Error('Download cancelled');
    if (statusCode !== 200)
      throw new Error(`Download failed (HTTP ${statusCode})`);
    // Never offer a recitation that is cut short.
    if (bytesWritten === 0 || (expected > 0 && bytesWritten !== expected)) {
      throw new Error('Download was incomplete');
    }
    await RNFS.moveFile(partial, target);
  } catch (error) {
    await RNFS.unlink(partial).catch(() => undefined);
    throw error;
  } finally {
    nativeJobId = undefined;
  }
  await setDownloaded(
    recitation.id,
    [...downloadedSurahs(recitation.id), surahId].sort((a, b) => a - b),
  );
}

export async function deleteDownload(recitationId: number, surahId: number) {
  await loading;
  await setDownloaded(
    recitationId,
    downloadedSurahs(recitationId).filter(id => id !== surahId),
  );
  await RNFS.unlink(filePath(recitationId, surahId)).catch(() => undefined);
}
