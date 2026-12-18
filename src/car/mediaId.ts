import type { ResumePoint } from '../player/resumeStore';

/**
 * Ids for everything in the car menus.
 *
 * Lists:
 *   root (the Quran and Bookmarks tabs) | quran | bookmarks
 *   recent | surahs | reciters | stations | downloads
 *   search/<query>
 *   surah/<surahId>                           reciters that recorded it
 *   reciter/<recitationId>                    surahs that can be streamed
 *   taudio/<translationAudioId>               surahs, for a recited translation
 *   downloaded/<recitationId>                 surahs on this phone
 *   toffline/<translationAudioId>             translated surahs on this phone
 * Playable:
 *   resume
 *   play/<recitationId>/<surahId>[/offline]
 *   surah-play/<surahId>[/<recitationId>]     with the usual reciter if none is given
 *   ayah/<surahId>/<ayah>[/<recitationId>]
 *   station/<stationId>                       live translation radio
 *   tplay/<translationAudioId>/<surahId>      recited translation, ayah by ayah
 */
export const reciterId = (recitationId: number, offline = false) =>
  `${offline ? 'downloaded' : 'reciter'}/${recitationId}`;

export const surahId = (id: number) => `surah/${id}`;

export const playId = (recitationId: number, surah: number, offline = false) =>
  `play/${recitationId}/${surah}${offline ? '/offline' : ''}`;

const optional = (id?: number) => (id === undefined ? '' : `/${id}`);

export const surahPlayId = (surah: number, recitationId?: number) =>
  `surah-play/${surah}${optional(recitationId)}`;

export const ayahPlayId = (
  surah: number,
  ayah: number,
  recitationId?: number,
) => `ayah/${surah}/${ayah}${optional(recitationId)}`;

export function parsePlayId(id: string): ResumePoint | undefined {
  const match = /^play\/(\d+)\/(\d+)(\/offline)?$/.exec(id);
  return match
    ? {
        recitationId: Number(match[1]),
        surahId: Number(match[2]),
        position: 0,
        offline: match[3] !== undefined,
      }
    : undefined;
}

export function parseSurahPlayId(id: string) {
  const match = /^surah-play\/(\d+)(?:\/(\d+))?$/.exec(id);
  return match
    ? {
        surahId: Number(match[1]),
        recitationId: match[2] ? Number(match[2]) : undefined,
      }
    : undefined;
}

export function parseAyahPlayId(id: string) {
  const match = /^ayah\/(\d+)\/(\d+)(?:\/(\d+))?$/.exec(id);
  return match
    ? {
        surahId: Number(match[1]),
        ayah: Number(match[2]),
        recitationId: match[3] ? Number(match[3]) : undefined,
      }
    : undefined;
}

export function parseReciterId(id: string) {
  const match = /^(reciter|downloaded)\/(\d+)$/.exec(id);
  return match
    ? { recitationId: Number(match[2]), offline: match[1] === 'downloaded' }
    : undefined;
}

export function parseSurahId(id: string) {
  const match = /^surah\/(\d+)$/.exec(id);
  return match ? Number(match[1]) : undefined;
}

export const stationId = (id: number) => `station/${id}`;

export function parseStationId(id: string) {
  const match = /^station\/(\d+)$/.exec(id);
  return match ? Number(match[1]) : undefined;
}

export const translationAudioId = (id: number, offline = false) =>
  `${offline ? 'toffline' : 'taudio'}/${id}`;

export function parseTranslationAudioId(id: string) {
  const match = /^(taudio|toffline)\/(\d+)$/.exec(id);
  return match
    ? { audioId: Number(match[2]), offline: match[1] === 'toffline' }
    : undefined;
}

export const translationPlayId = (audioId: number, surah: number) =>
  `tplay/${audioId}/${surah}`;

export function parseTranslationPlayId(id: string) {
  const match = /^tplay\/(\d+)\/(\d+)$/.exec(id);
  return match
    ? { audioId: Number(match[1]), surahId: Number(match[2]) }
    : undefined;
}
