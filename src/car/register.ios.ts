import {
  AlertTemplate,
  CarPlay,
  ListTemplate,
  NowPlayingTemplate,
  TabBarTemplate,
  type ListSection,
} from 'react-native-carplay';
import { downloads } from '../offline/downloads';
import { translationDownloads } from '../offline/translationDownloads';
import { ensurePlayer } from '../player/setup';
import { savePosition } from '../player/playback';
import { resumePoint } from '../player/resumeStore';
import { bookmarks } from '../storage/bookmarks';
import { favourites } from '../storage/favourites';
import { getMenu, play, TABS, type MenuItem } from './menu';

/**
 * CarPlay: a tab bar with Quran and Bookmarks, one ListTemplate per menu in menu.ts, and the
 * system NowPlayingTemplate.
 */

const TAB_ICONS: Record<string, string> = {
  quran: 'book',
  bookmarks: 'bookmark',
};

const RETRY_ID = 'retry';

interface Screen {
  template: ListTemplate;
  refresh(): Promise<void>;
}

/** Reused between visits: react-native-carplay never releases a template or its listeners. */
const screens = new Map<string, Screen>();
let nowPlaying: NowPlayingTemplate | undefined;
let rootTemplate: TabBarTemplate | undefined;

function getScreen(menuId: string, title: string): Screen {
  const existing = screens.get(menuId);
  if (existing) return existing;

  let items: MenuItem[] = [];
  const show = (next: MenuItem[]) => {
    items = next;
    template.updateSections(toSections(next));
  };
  const refresh = async () => {
    try {
      show(await getMenu(menuId));
    } catch (error) {
      console.warn('[carplay]', error);
      if (items.length === 0 || items[0]?.id === RETRY_ID) {
        show([
          {
            id: RETRY_ID,
            title: 'Could not load',
            subtitle: 'Tap to try again',
            playable: true,
          },
        ]);
      }
    }
  };

  const template = new ListTemplate({
    title,
    sections: [],
    emptyViewTitleVariants: ['Loading…'],
    backButtonHidden: menuId in TAB_ICONS,
    tabTitle: menuId in TAB_ICONS ? title : undefined,
    tabSystemImageName: TAB_ICONS[menuId],
    // CarPlay shows a spinner on the row until this settles, so it must never reject.
    async onItemSelect({ index }) {
      const item = items[index];
      if (!item) return;
      try {
        if (item.id === RETRY_ID) {
          await refresh();
        } else if (item.playable) {
          await play(item.id);
          openNowPlaying();
        } else {
          const screen = getScreen(item.id, item.title);
          await screen.refresh();
          CarPlay.pushTemplate(screen.template);
        }
      } catch (error) {
        console.warn('[carplay]', error);
        showError();
      }
    },
  });

  const screen = { template, refresh };
  screens.set(menuId, screen);
  return screen;
}

/** Row indexes reported by CarPlay run across all sections, in the order of `items`. */
function toSections(items: MenuItem[]): ListSection[] {
  const sections: ListSection[] = [];
  let group: string | undefined;
  items.forEach((item, i) => {
    if (i === 0 || item.group !== group) {
      group = item.group;
      sections.push({
        header: group,
        sectionIndexTitle: group?.length === 1 ? group : undefined,
        items: [],
      });
    }
    sections[sections.length - 1]!.items.push({
      text: item.title,
      detailText: item.subtitle,
      showsDisclosureIndicator: !item.playable,
    });
  });
  return sections;
}

/**
 * Play, pause, next, previous and the scrubber on this screen belong to iOS. They use the
 * capabilities set in player/setup.ts and arrive as remote events in player/service.ts.
 */
function openNowPlaying() {
  nowPlaying ??= new NowPlayingTemplate({
    albumArtistButtonEnabled: false,
    upNextButtonEnabled: true,
    upNextButtonTitle: 'Surahs',
    onUpNextButtonPressed: () => CarPlay.popTemplate(),
  });
  CarPlay.pushTemplate(nowPlaying);
}

function showError() {
  const alert = new AlertTemplate({
    titleVariants: ['Could not play. Check your connection.', 'Could not play'],
    actions: [{ id: 'ok', title: 'OK' }],
    onActionButtonPressed: () => CarPlay.dismissTemplate(),
  });
  CarPlay.presentTemplate(alert);
}

export function registerCar() {
  const refreshHome = () => {
    if (!CarPlay.connected) return;
    TABS.forEach(tab => screens.get(tab.id)?.refresh());
  };
  resumePoint.subscribe(refreshHome);
  favourites.subscribe(refreshHome);
  downloads.subscribe(refreshHome);
  translationDownloads.subscribe(refreshHome);
  bookmarks.subscribe(refreshHome);

  const onConnect = () => {
    ensurePlayer().catch(error => console.warn('[carplay]', error));
    const tabs = TABS.map(tab => getScreen(tab.id, tab.title));
    rootTemplate ??= new TabBarTemplate({
      templates: tabs.map(tab => tab.template),
      onTemplateSelect: () => undefined,
    });
    CarPlay.setRootTemplate(rootTemplate, false);
    CarPlay.enableNowPlaying(true);
    tabs.forEach(tab => tab.refresh());
  };
  CarPlay.registerOnConnect(onConnect);
  CarPlay.registerOnDisconnect(() => {
    savePosition().catch(() => undefined);
  });
  // Launched by the car itself: the connection may have been made before this code ran.
  if (CarPlay.connected) onConnect();
}
