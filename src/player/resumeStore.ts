import { readJson, writeJson } from '../storage/json';
import { observable } from '../storage/observable';

const KEY = 'resume';
const WRITE_EVERY_MS = 5_000;

export interface ResumePoint {
  readonly recitationId: number;
  readonly surahId: number;
  /** Seconds. */
  readonly position: number;
  /** Playing from the Downloaded list, so the queue must hold downloaded surahs only. */
  readonly offline: boolean;
}

/** The last place listened to. Subscribers are told when the surah changes, not on every tick. */
export const resumePoint = observable<ResumePoint | undefined>(undefined);

let latest: ResumePoint | undefined;
let writtenAt = 0;

const loading = readJson<ResumePoint>(KEY).then(saved => {
  if (saved && !latest) {
    latest = saved;
    resumePoint.set(saved);
  }
});

export async function loadResumePoint(): Promise<ResumePoint | undefined> {
  await loading;
  return latest;
}

/**
 * Called every second while playing. Disk writes are spaced out unless `flush` is set, which is
 * done whenever playback pauses, the surah changes, or the car disconnects.
 */
export async function saveResumePoint(
  point: ResumePoint,
  flush = false,
): Promise<void> {
  const surahChanged =
    latest?.surahId !== point.surahId ||
    latest.recitationId !== point.recitationId ||
    latest.offline !== point.offline;
  latest = point;
  if (surahChanged) resumePoint.set(point);
  if (flush || surahChanged || Date.now() - writtenAt >= WRITE_EVERY_MS) {
    writtenAt = Date.now();
    await writeJson(KEY, point);
  }
}
