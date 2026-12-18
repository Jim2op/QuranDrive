# QuranDrive

Quran audio streaming built for car displays: Apple CarPlay and Android Auto, with a companion
phone app for reading, bookmarks, translations and downloads.

In the car there are two tabs, as on the phone: **Quran** and **Bookmarks** (a tab bar on CarPlay,
root tabs on Android Auto). The Quran tab has **Resume**, then **Reciters**, **Translation audio** and
**Downloaded**, then every surah. Audio is at most three taps away: surah → reciter, or Reciters →
reciter → surah. Resume takes one.

On the phone there are two tabs, **Quran** and **Bookmarks**. Each keeps its own place; tapping the
tab you are on goes back to its first screen.

- **Quran tab**: what it plays and shows (reciter, translations under each ayah, translation audio),
  then every surah with a search box. "Edit reciter & translations" opens one screen where all
  three are changed; tap a line on the summary to open that one directly.
- **Surahs**: a surah opens with its Arabic text and the chosen translations. Play it, or tap ▶ on an
  ayah to start there. "Change reciter" picks who recites, and that choice is remembered.
- **Bookmarks**: ☆ on an ayah, a surah or a reciter. They are listed on the phone and in the car;
  ✕ on the Bookmarks screen removes one.
- **Translation audio**, two kinds:
  - *By surah*, from EveryAyah (English, Urdu, Persian, Bosnian, Azerbaijani, and Arabic with
    English): one file per ayah, so it starts at any surah, highlights the ayah being heard, and
    carries on to the next surah. The Bismillah plays before ayah 1 when Quran.com's `bismillah_pre`
    says the surah opens with it and EveryAyah has it recorded for that translation (only English and
    Farhat Hashmi's Urdu do). For a translation without it, another translator's recording is
    played, and it is labelled: the surah screen says whose voice it is, and the track shows
    "Bismillah (another translator)" with that translator's name. If nobody recorded it, playback
    starts at ayah 1.
    Choose one under Translation audio, then use "Play translation" on
    a surah. In the car: Translation audio → translator → surah.
    **Downloadable** a surah at a time: ↓ on the surah's Translation audio card, or › next to a
    translator for its surah list and "Download all". A surah counts as downloaded only when every
    ayah Quran.com lists for it is saved; any ayah file that goes missing streams instead. In the car,
    downloaded translations appear under Downloaded.
  - *Live*, MP3Quran's translation stations: continuous, so they cannot start at a chosen surah.
  Neither replaces the recitation Resume point.
- **Theme**: black and olive green (`src/ui/theme.ts`).
- **Translations**: any number from Quran.com's list (126, in many languages), shown in the order
  picked. None leaves the Arabic on its own.
- **Ayah playback** uses MP3Quran's ayah timings, which 138 recitations have. For other reciters,
  playback starts at the beginning of the surah and the app says so. The ayah being heard is
  highlighted.

## Web prototype (fastest way to work on it)

```sh
npm install
npm run web        # http://localhost:5173, reloads as you save
```

The page shows the phone screen, a stand-in for the car display and a debug panel. It runs the
real code in `src/`: API layer, car menus, voice search, queue, Resume and retries. Only the native
parts are replaced (`web/shims/`):

- **Audio:** a browser `<audio>` element instead of react-native-track-player. The car display's
  buttons send the same remote events a steering wheel does, and so do keyboard media keys.
- **Storage:** `localStorage` instead of AsyncStorage. "Clear saved data" in the debug panel resets it.
- **Downloads:** recitations stream only. Translation audio can be downloaded: it is kept in the
  browser's Cache Storage (`src/offline/ayahStore.web.ts`) and played from there.
- **Car display:** shows the same menus as CarPlay and Android Auto (`src/car/menu.ts`), drawn by
  the page. The real templates still need a native build.

"Turn car off" pauses and saves the position, as unplugging does in a real car. Reload the page and
the car display offers Resume.

## Run it on a phone

```sh
npm install        # also applies patches/
npm test
npm run check:apis # checks the real APIs against the app's own code

npm run android    # needs JDK 17

cd ios && bundle install && bundle exec pod install && cd ..   # macOS only
npm run ios
```

**See it in a car display**

- CarPlay: in the iOS Simulator, choose I/O → External Displays → CarPlay.
- Android Auto: install the Desktop Head Unit from the Android SDK Manager, turn on "Unknown sources"
  in Android Auto's developer settings, then run `desktop-head-unit`.
- Without any car UI: `cd android && ./gradlew connectedReleaseAndroidTest` connects to the app the
  way Android Auto does, then browses, plays, skips and pauses.

## Structure

```
web/                          Browser prototype: workbench page, car stand-in, shims
index.js                      Registers phone UI, player service and car. No car code lives in React.
src/
  api/        http.ts         Axios clients for the two APIs
              parse.ts        Validation, audio URLs. Rejects bad data, never edits it
              catalog.ts      Memory → disk → network cache; verses, translations, ayah timings
  player/     setup.ts        TrackPlayer buffering, audio session, controls
              playback.ts     Queue, play, resume, next/previous
              service.ts      Lock screen / steering wheel / car events, retry after signal loss
              resumeStore.ts  Last reciter, surah and position
  storage/    bookmarks.ts    Ayah and surah bookmarks
              favourites.ts   Bookmarked reciters
              settings.ts     Chosen translations and reciter
  offline/    downloads.ts    Downloaded surahs
              translationDownloads.ts  Downloaded translation audio, a surah at a time
              ayahStore.ts    Where those ayah files are kept (files; Cache Storage on the web)
  car/        menu.ts         The menus, shared by both platforms
              register.ios.ts      CarPlay ListTemplate + NowPlayingTemplate
              register.android.ts  Answers the Android Auto service
              search.ts       Voice requests
  ui/         App.tsx         Phone app: Quran and Bookmarks tabs, a screen stack per tab, player bar
              choices.ts      The reciter, translations and translation audio in use
              screens/        Quran, QuranSettings, Surah, ReciterPicker, Reciter,
                              TranslationAudio, Bookmarks
ios/QuranDrive/               CarSceneDelegate, PhoneSceneDelegate, entitlements, Info.plist
android/.../car/              CarMediaService and its bridge to JS
patches/                      Changes to react-native-track-player
```

## Data rules

Sources: Quran.com (text, translations), MP3Quran (recitations, timings, live stations) and
EveryAyah (recited translations, ayah by ayah). EveryAyah's catalogue is only used if its ayah counts
match Quran.com's for every surah. In the browser prototype it is read through the Vite dev proxy,
because it sends no CORS header; the audio files themselves need no proxy.


- No surah names, reciter names or Quran text appear in the code. Everything shown comes from
  Quran.com (`/chapters`) and MP3Quran (`/reciters`), unmodified and frozen in memory.
- A response is refused as a whole if it does not have exactly 114 chapters in order, or if any entry
  is malformed. Audio is only accepted from `mp3quran.net` over HTTPS.
- The last good response is stored as received so menus work offline. It is re-validated on each read
  and refreshed daily.

## Android Auto

CarPlay uses `react-native-carplay`. Android Auto does not, on purpose. On Android that library
registers a *navigation* app built on Car App Library templates, and Google currently limits media
apps that use those templates to internal and closed testing
([docs](https://developer.android.com/training/cars/apps/media)). The route that can ship is a
`MediaBrowserService`: the app supplies the lists, and Android Auto draws them and its own Now
Playing screen.

## Pinned versions

React Native stays on **0.81** with the legacy architecture. `react-native-track-player` 4.1.2 and
`react-native-carplay` 2.4.1-beta.0 both depend on it, and 0.82 removed it. Upgrading React Native
means replacing or porting those two libraries first.

The `react-native-track-player` patch does two things: lets the player start when the car launches
the app in the background, and shares its media session with `CarMediaService`.

## Before release

1. **CarPlay entitlement.** Request `com.apple.developer.carplay-audio` at
   https://developer.apple.com/contact/carplay. Device builds will not sign until Apple grants it and
   your provisioning profile includes it. The simulator works without it.
2. **Google Play.** Opt in to Android Auto under Advanced settings → Form factors. Apps are reviewed
   for driver safety.
3. **App identity.** Replace the `com.qurandrive` and iOS bundle identifiers, the icons, and the debug
   signing key used for Android release builds.
4. **API terms.** Confirm the three sources' terms cover your distribution and the offline downloads.
