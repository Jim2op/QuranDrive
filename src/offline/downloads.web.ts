import { observable } from '../storage/observable';

/** Downloads need the phone build. In the browser everything streams. */
/** Same shape as in downloads.ts. */
interface ActiveDownload {
  readonly recitationId: number;
  readonly surahId: number;
  readonly progress: number;
  readonly remaining: number;
}

export const downloadsSupported = false;

export const downloads = observable<
  Readonly<Record<string, readonly number[]>>
>({});
export const activeDownload = observable<ActiveDownload | undefined>(undefined);
export const loadDownloads = async () => {};
export const downloadedSurahs = (
  _recitationId: number,
): readonly number[] => [];
export const downloadedPath = (
  _recitationId: number,
  _surahId: number,
): string | undefined => undefined;
export const download = async (..._args: unknown[]) => {
  throw new Error('Downloads only work in the phone app.');
};
export const cancelDownloads = () => {};
export const deleteDownload = async (..._args: unknown[]) => {};
