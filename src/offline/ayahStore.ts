import { Platform } from 'react-native';
import RNFS from 'react-native-fs';

/**
 * Where downloaded translation ayahs live on the phone: one MP3 per ayah, as EveryAyah serves them.
 * Library/ on iOS for the same reason as recitations (see downloads.ts).
 */
const ROOT = `${
  Platform.OS === 'ios' ? RNFS.LibraryDirectoryPath : RNFS.DocumentDirectoryPath
}/translations`;

const pad3 = (n: number) => String(n).padStart(3, '0');
const folder = (audioId: number) => `${ROOT}/${audioId}`;
const filePath = (audioId: number, surahId: number, ayah: number) =>
  `${folder(audioId)}/${pad3(surahId)}${pad3(ayah)}.mp3`;

const running = new Set<number>();

export const hasAyah = (audioId: number, surahId: number, ayah: number) =>
  RNFS.exists(filePath(audioId, surahId, ayah));

/** Saves one ayah, or nothing at all: a file only appears once it has fully arrived. */
export async function saveAyah(
  audioId: number,
  surahId: number,
  ayah: number,
  url: string,
) {
  const target = filePath(audioId, surahId, ayah);
  const partial = `${target}.part`;
  await RNFS.mkdir(folder(audioId), { NSURLIsExcludedFromBackupKey: true });
  let expected = 0;
  const { jobId, promise } = RNFS.downloadFile({
    fromUrl: url,
    toFile: partial,
    begin: ({ contentLength }) => {
      expected = contentLength;
    },
  });
  running.add(jobId);
  try {
    const { statusCode, bytesWritten } = await promise;
    if (statusCode !== 200)
      throw new Error(`Download failed (HTTP ${statusCode})`);
    if (bytesWritten === 0 || (expected > 0 && bytesWritten !== expected))
      throw new Error('Download was incomplete');
    await RNFS.moveFile(partial, target);
  } catch (error) {
    await RNFS.unlink(partial).catch(() => undefined);
    throw error;
  } finally {
    running.delete(jobId);
  }
}

export async function removeAyahs(
  audioId: number,
  surahId: number,
  ayahs: readonly number[],
) {
  for (const ayah of ayahs)
    await RNFS.unlink(filePath(audioId, surahId, ayah)).catch(() => undefined);
}

/** Local addresses for the ayahs asked for, in order, or undefined for any that is missing. */
export const localAyahUrls = (
  audioId: number,
  surahId: number,
  ayahs: readonly number[],
) =>
  Promise.all(
    ayahs.map(async ayah => {
      const path = filePath(audioId, surahId, ayah);
      return (await RNFS.exists(path)) ? `file://${path}` : undefined;
    }),
  );

export function stopSaving() {
  running.forEach(jobId => RNFS.stopDownload(jobId));
}
