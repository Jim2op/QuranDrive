import { AppRegistry, NativeEventEmitter, NativeModules } from 'react-native';
import { downloads } from '../offline/downloads';
import { translationDownloads } from '../offline/translationDownloads';
import { playbackService } from '../player/service';
import { ensurePlayer } from '../player/setup';
import { resumePoint } from '../player/resumeStore';
import { bookmarks } from '../storage/bookmarks';
import { favourites } from '../storage/favourites';
import { getMenu, play, playSearch, type MenuItem } from './menu';

/** Android Auto: answers CarMediaService.kt, which the car host browses and draws. */

type CarMediaRequest =
  | { type: 'children'; requestId: number; parentId: string }
  | { type: 'play'; mediaId: string }
  | { type: 'search'; query: string };

interface CarMediaModule {
  ready(): void;
  resolveChildren(requestId: number, items: MenuItem[]): void;
  notifyChildrenChanged(parentId: string): void;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

const CarMedia = NativeModules.CarMedia as CarMediaModule;

async function answer(request: CarMediaRequest) {
  if (request.type === 'play') return play(request.mediaId);
  if (request.type === 'search') return playSearch(request.query);

  const { requestId, parentId } = request;
  let items: MenuItem[];
  try {
    items = await getMenu(parentId);
    // Android Auto shows the top level as tabs, which must open lists. Resume is also the first
    // row of Bookmarks, and Android offers its own resume control.
  } catch (error) {
    console.warn('[android-auto]', error);
    // Opening this row asks for the same list again.
    items = [
      {
        id: parentId,
        title: 'Could not load',
        subtitle: 'Tap to try again',
        playable: false,
      },
    ];
  }
  CarMedia.resolveChildren(requestId, items);
}

let listening = false;

async function startCarMedia() {
  if (!listening) {
    listening = true;
    new NativeEventEmitter(CarMedia).addListener(
      'CarMediaRequest',
      (request: CarMediaRequest) => {
        answer(request).catch(error => console.warn('[android-auto]', error));
      },
    );
    const refreshHome = () => {
      CarMedia.notifyChildrenChanged('quran');
      CarMedia.notifyChildrenChanged('bookmarks');
    };
    resumePoint.subscribe(refreshHome);
    favourites.subscribe(refreshHome);
    downloads.subscribe(refreshHome);
    translationDownloads.subscribe(refreshHome);
    bookmarks.subscribe(refreshHome);
    CarMedia.ready();
  }
  // Creating the player also creates the media session that the car is waiting for.
  await playbackService();
  await ensurePlayer();
}

export function registerCar() {
  // Started by CarMediaService. It stays pending for as long as the car is connected, because
  // Android stops JS timers when there is neither an activity nor a running task.
  AppRegistry.registerHeadlessTask('CarMedia', () => async () => {
    await startCarMedia();
    await new Promise<never>(() => undefined);
  });
}
