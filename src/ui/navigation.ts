import { createContext, useContext } from 'react';
import type { Chapter, Recitation } from '../api/types';

export type Tab = 'quran' | 'bookmarks';

/** Which section the Quran settings screen opens with. */
export type SettingsSection = 'reciter' | 'translations' | 'audio';

export type Route =
  | { name: 'quran' }
  | { name: 'bookmarks' }
  | { name: 'settings'; open?: SettingsSection }
  | { name: 'surah'; surahId: number; ayah?: number }
  | { name: 'pickReciter'; surahId: number }
  | { name: 'reciter'; recitationId: number }
  | { name: 'translationAudio'; audioId: number };

export interface Navigation {
  /** Opens a screen in the current tab, or in the tab named. */
  push(route: Route, tab?: Tab): void;
  back(): void;
  /** False on a tab's first screen. */
  canGoBack: boolean;
}

export const NavigationContext = createContext<Navigation>({
  push() {},
  back() {},
  canGoBack: false,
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
