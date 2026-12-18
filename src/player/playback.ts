import TrackPlayer, {
  type PlaybackActiveTrackChangedEvent,
  type PlaybackProgressUpdatedEvent,
  type Track,
} from 'react-native-track-player';
import {
  getAyahTimings,
  getChapter,
  getChapters,
  getRecitation,
  bismillahSource,
  getTranslationAudioById,
  getRecitations,
} from '../api/catalog';
import type { Recitation, Station, TranslationAudio } from '../api/types';
import { favourites, loadFavourites } from '../storage/favourites';
import { loadSettings, settings } from '../storage/settings';
import { audioUrl, ayahAudioUrl } from '../api/parse';
import {
  downloadedPath,
  downloadedSurahs,
  loadDownloads,
} from '../offline/downloads';
import {
  savedAyahUrls,
  savedBismillahFrom,
} from '../offline/translationDownloads';
import {
  loadResumePoint,
  saveResumePoint,
  type ResumePoint,
} from './resumeStore';
import { ensurePlayer } from './setup';

interface SurahTrack extends Track {
  recitationId: number;
  surahId: number;
  offline: boolean;
}

/** Marks the one track queued for a live translation station. */
export interface StationTrack extends Track {
  stationId: number;
}

export const isStationTrack = (
  track: Track | undefined,
): track is StationTrack => typeof track?.stationId === 'number';

/** One ayah of a recited translation from EveryAyah. */
export interface TranslationTrack extends Track {
  translationAudioId: number;
  surahId: number;
  ayah: number;
}

export const isTranslationTrack = (
  track: Track | undefined,
): track is TranslationTrack => typeof track?.translationAudioId === 'number';

/**
 * The live station or translation playing, if any. Neither moves the surah resume point, so Resume
 * always returns to the last recitation heard.
 */
let station: Station | undefined;
let translation: { audio: TranslationAudio; surahId: number } | undefined;

/** Surah ids in the player's queue, in order. */
let queue: readonly number[] = [];
/** What is loaded now. Undefined until something has been played since launch. */
let current: ResumePoint | undefined;
/**
 * Filling the queue briefly makes its first track active. Until the surah that was asked for shows
 * up, track events must not overwrite the saved position.
 */
let awaitingSurah: number | undefined;
let tail: Promise<unknown> = Promise.resolve();

/** Runs player commands one at a time, so quick taps cannot interleave. */
function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const result = tail.then(work);
  tail = result.catch(() => undefined);
  return result;
}

/** Plays a surah, with the rest of that recitation queued around it for Next and Previous. */
export const playFrom = (point: ResumePoint) => enqueue(() => start(point));

async function start(point: ResumePoint) {
  const [chapters, recitation] = await Promise.all([
    getChapters(),
    getRecitation(point.recitationId),
    ensurePlayer(),
    loadDownloads(),
  ]);
  const surahIds = point.offline
    ? downloadedSurahs(recitation.id)
    : recitation.surahIds;
  const index = surahIds.indexOf(point.surahId);
  if (index < 0)
    throw new Error('This surah is not available for this reciter');

  const tracks = surahIds.map((surahId): SurahTrack => {
    const path = downloadedPath(recitation.id, surahId);
    return {
      url: path ? `file://${path}` : audioUrl(recitation, surahId),
      title: chapters[surahId - 1]!.name_simple,
      artist: recitation.reciterName,
      album: recitation.recitationName,
      contentType: 'audio/mpeg',
      recitationId: recitation.id,
      surahId,
      offline: point.offline,
    };
  });

  awaitingSurah = point.surahId;
  try {
    await TrackPlayer.reset();
    await TrackPlayer.add(tracks);
    await TrackPlayer.skip(index, point.position);
  } catch (error) {
    awaitingSurah = undefined;
    current = undefined;
    throw error;
  }
  queue = surahIds;
  current = point;
  station = undefined;
  translation = undefined;
  await TrackPlayer.play();
  await saveResumePoint(point, true);
}

/**
 * The reciter to use when only a surah was chosen: the one asked for, else the one picked on the
 * phone, else the last one heard, else the first favourite, else the first that recorded it.
 */
export async function recitationFor(
  surahId: number,
  preferred?: number,
): Promise<Recitation> {
  const [recitations, last] = await Promise.all([
    getRecitations(),
    loadResumePoint(),
    loadSettings(),
    loadFavourites(),
  ]);
  const candidates = [
    preferred,
    settings.get().recitationId,
    last?.recitationId,
    ...favourites.get(),
  ];
  for (const id of candidates) {
    const match = recitations.find(
      item => item.id === id && item.surahIds.includes(surahId),
    );
    if (match) return match;
  }
  const any = recitations.find(item => item.surahIds.includes(surahId));
  if (!any) throw new Error('No reciter has recorded this surah');
  return any;
}

/**
 * Plays a live translation station. It has no surahs or position, so the saved surah resume point
 * is left alone: Resume later goes back to the last surah heard.
 */
export const playStation = (chosen: Station) =>
  enqueue(async () => {
    await ensurePlayer();
    await savePosition();
    const track: StationTrack = {
      url: chosen.url,
      title: chosen.name,
      artist: 'Translation radio',
      isLiveStream: true,
      contentType: 'audio/mpeg',
      stationId: chosen.id,
    };
    await TrackPlayer.reset();
    await TrackPlayer.add([track]);
    queue = [];
    current = undefined;
    station = chosen;
    translation = undefined;
    await TrackPlayer.play();
  });

/** Plays a surah's recited translation, ayah by ayah, then carries on with the next surah. */
export const playTranslation = (
  audio: TranslationAudio,
  surahId: number,
  ayah = 1,
) => enqueue(() => startTranslation(audio, surahId, ayah));

async function startTranslation(
  audio: TranslationAudio,
  surahId: number,
  ayah: number,
) {
  const [chapter] = await Promise.all([getChapter(surahId), ensurePlayer()]);
  if (ayah < 1 || ayah > chapter.verses_count)
    throw new Error(`No ayah ${ayah} in ${chapter.name_simple}`);
  await savePosition();
  // 0 is the Bismillah: before ayah 1 when Quran.com says the surah opens with it.
  const ayahs = Array.from({ length: chapter.verses_count + 1 }, (_, n) => n);
  const saved = await savedAyahUrls(audio.id, surahId, ayahs);
  const source = chapter.bismillah_pre
    ? await bismillahFor(audio, surahId, saved[0] !== undefined)
    : undefined;
  const withBismillah = source !== undefined;
  const tracks: TranslationTrack[] = [];
  for (const n of withBismillah ? ayahs : ayahs.slice(1)) {
    const borrowed = n === 0 && source!.id !== audio.id;
    tracks.push({
      url: saved[n] ?? ayahAudioUrl(n === 0 ? source! : audio, surahId, n),
      title:
        n === 0
          ? `${chapter.name_simple} · Bismillah${
              borrowed ? ' (another translator)' : ''
            }`
          : `${chapter.name_simple} ${surahId}:${n}`,
      artist: borrowed ? `Bismillah read by ${source!.name}` : audio.name,
      album: 'Translation',
      contentType: 'audio/mpeg',
      translationAudioId: audio.id,
      surahId,
      ayah: n,
    });
  }
  await TrackPlayer.reset();
  await TrackPlayer.add(tracks);
  // From ayah 1 the Bismillah plays first; from a later ayah it is skipped.
  await TrackPlayer.skip(withBismillah && ayah > 1 ? ayah : ayah - 1);
  queue = [];
  current = undefined;
  station = undefined;
  translation = { audio, surahId };
  await TrackPlayer.play();
}

/**
 * The translation whose Bismillah recording to play: this one's own, or another translator's when
 * this one did not record it (the track then says so). A downloaded copy is used if there is one.
 */
async function bismillahFor(
  audio: TranslationAudio,
  surahId: number,
  downloaded: boolean,
): Promise<TranslationAudio | undefined> {
  if (downloaded) {
    const from = await savedBismillahFrom(audio.id, surahId);
    return from === undefined
      ? audio
      : getTranslationAudioById(from).catch(() => audio);
  }
  return bismillahSource(audio, surahId);
}

/** The last ayah of a translation finished: go on to the next surah. */
export const onQueueEnded = () =>
  enqueue(async () => {
    if (translation && translation.surahId < (await getChapters()).length)
      await startTranslation(translation.audio, translation.surahId + 1, 1);
  });

export async function playSurah(surahId: number, recitationId?: number) {
  const recitation = await recitationFor(surahId, recitationId);
  await playFrom({
    recitationId: recitation.id,
    surahId,
    position: 0,
    offline: false,
  });
}

/**
 * Starts at the ayah when MP3Quran has timings for that recitation. Otherwise plays the surah from
 * the beginning. Returns whether it could start at the ayah itself.
 */
export async function playAyah(
  surahId: number,
  ayah: number,
  recitationId?: number,
) {
  const recitation = await recitationFor(surahId, recitationId);
  const timings = await getAyahTimings(recitation.id, surahId).catch(
    () => undefined,
  );
  const start = timings?.find(timing => timing.ayah === ayah)?.start;
  await playFrom({
    recitationId: recitation.id,
    surahId,
    position: start ?? 0,
    offline: false,
  });
  return start !== undefined;
}

/** Continues where the listener left off. Returns false if nothing has been played yet. */
export const resume = () =>
  enqueue(async () => {
    if (current || station || translation) {
      await TrackPlayer.play();
      return true;
    }
    const saved = await loadResumePoint();
    if (!saved) return false;
    await start(saved);
    return true;
  });

export const pause = () =>
  enqueue(async () => {
    await TrackPlayer.pause();
    await savePosition();
  });

export const nextSurah = () =>
  enqueue(async () => {
    if (station) return;
    if (translation) {
      if (translation.surahId < (await getChapters()).length)
        await startTranslation(translation.audio, translation.surahId + 1, 1);
      return;
    }
    await TrackPlayer.skipToNext();
  });

export const previousSurah = () =>
  enqueue(async () => {
    const index = await TrackPlayer.getActiveTrackIndex();
    if (station) return;
    if (translation) {
      // Back to the start of this surah, or to the surah before if already there.
      const playing = await TrackPlayer.getActiveTrack();
      const atStart = !isTranslationTrack(playing) || playing.ayah <= 1;
      const surahId =
        !atStart || translation.surahId === 1
          ? translation.surahId
          : translation.surahId - 1;
      await startTranslation(translation.audio, surahId, 1);
      return;
    }
    await (index ? TrackPlayer.skipToPrevious() : TrackPlayer.seekTo(0));
  });

export const seekTo = (position: number) =>
  enqueue(async () => {
    await TrackPlayer.seekTo(position);
    await savePosition();
  });

/** Writes the exact position now. Called on pause and when the car disconnects. */
export async function savePosition() {
  if (!current || awaitingSurah !== undefined) return;
  const { position } = await TrackPlayer.getProgress();
  if (position > 0) {
    current = { ...current, position };
    await saveResumePoint(current, true);
  }
}

export async function onTrackChanged({
  track,
}: PlaybackActiveTrackChangedEvent) {
  const surah = track as SurahTrack | undefined;
  if (!surah || isStationTrack(track) || isTranslationTrack(track)) return;
  if (awaitingSurah !== undefined) {
    if (surah.surahId === awaitingSurah) awaitingSurah = undefined;
    return; // start() has already recorded this surah and its position.
  }
  if (
    current?.surahId === surah.surahId &&
    current.recitationId === surah.recitationId
  )
    return;
  current = {
    recitationId: surah.recitationId,
    surahId: surah.surahId,
    position: 0,
    offline: surah.offline,
  };
  await saveResumePoint(current, true);
}

export async function onProgress({
  position,
  track,
}: PlaybackProgressUpdatedEvent) {
  if (!current || position <= 0 || queue[track] !== current.surahId) return;
  awaitingSurah = undefined;
  current = { ...current, position };
  await saveResumePoint(current);
}
