import { readJson, writeJson } from './json';
import { observable } from './observable';

const KEY = 'bookmarks';

/** A whole surah, or one ayah of it. Reciters are bookmarked separately, in favourites.ts. */
export interface Bookmark {
  readonly surahId: number;
  readonly ayah?: number;
  /** The reciter it was bookmarked with, if one was playing. Used when it is played again. */
  readonly recitationId?: number;
  readonly createdAt: number;
}

/** Newest first. */
export const bookmarks = observable<readonly Bookmark[]>([]);

const loading = readJson<Bookmark[]>(KEY).then(saved => {
  if (saved) bookmarks.set(saved);
});

export const loadBookmarks = () => loading;

const same = (bookmark: Bookmark, surahId: number, ayah?: number) =>
  bookmark.surahId === surahId && bookmark.ayah === ayah;

export const isBookmarked = (surahId: number, ayah?: number) =>
  bookmarks.get().some(bookmark => same(bookmark, surahId, ayah));

export async function toggleBookmark(
  surahId: number,
  ayah?: number,
  recitationId?: number,
) {
  await loading;
  const current = bookmarks.get();
  bookmarks.set(
    isBookmarked(surahId, ayah)
      ? current.filter(bookmark => !same(bookmark, surahId, ayah))
      : [{ surahId, ayah, recitationId, createdAt: Date.now() }, ...current],
  );
  await writeJson(KEY, bookmarks.get());
}
