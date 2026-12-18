import { createContext, useContext } from 'react';
import type { Chapter, Recitation } from '../api/types';

export type Route =
  | { name: 'home' }
  | { name: 'surahs' }
  | { name: 'surah'; surahId: number; ayah?: number }
  | { name: 'pickReciter'; surahId: number }
  | { name: 'reciters' }
  | { name: 'reciter'; recitationId: number }
  | { name: 'bookmarks' }
  | { name: 'translations' }
  | { name: 'stations' }
  | { name: 'translationAudio'; audioId: number };

export interface Navigation {
  push(route: Route): void;
  back(): void;
}

export const NavigationContext = createContext<Navigation>({
  push() {},
  back() {},
});
export const useNavigation = () => useContext(NavigationContext);

/** Loaded once by App. Screens below it can assume both lists are present. */
export interface Catalog {
  chapters: readonly Chapter[];
  recitations: readonly Recitation[];
}
export const CatalogContext = createContext<Catalog>({
  chapters: [],
  recitations: [],
});
export const useCatalog = () => useContext(CatalogContext);
