/** Everything here is read-only: data is shown exactly as the APIs return it. */

/** Quran.com API `/chapters` entry (the fields this app uses). */
export interface Chapter {
  readonly id: number;
  readonly name_simple: string;
  readonly name_arabic: string;
  readonly verses_count: number;
  /** Quran.com: whether the surah is read with the Bismillah before ayah 1. */
  readonly bismillah_pre: boolean;
}

/**
 * One recitation by one reciter. MP3Quran reciters can have several ("moshaf"); each becomes its own
 * row so that choosing one never costs the driver an extra tap.
 */
export interface Recitation {
  /** MP3Quran moshaf id. Unique across reciters. */
  readonly id: number;
  readonly reciterId: number;
  readonly reciterName: string;
  /** Section letter supplied by the API. */
  readonly letter: string;
  readonly recitationName: string;
  readonly server: string;
  /** Surahs that were actually recorded. Not every recitation is complete. */
  readonly surahIds: readonly number[];
}

/** Quran.com API `/resources/translations` entry. */
export interface Translation {
  readonly id: number;
  readonly name: string;
  readonly author: string;
  readonly language: string;
}

/** One ayah from Quran.com API `/verses/by_chapter`, with the chosen translations. */
export interface Verse {
  readonly number: number;
  /** Uthmani script, exactly as returned. */
  readonly text: string;
  /**
   * Exactly as returned, which can include footnote markers as HTML. Use `readableTranslation` to
   * display it.
   */
  readonly translations: readonly {
    readonly translationId: number;
    readonly text: string;
  }[];
}

/** MP3Quran `/ayat_timing`: where each ayah starts in that recitation's audio file. */
export interface AyahTiming {
  /** 0 is the opening before the first ayah. */
  readonly ayah: number;
  /** Seconds. */
  readonly start: number;
}

/** A live MP3Quran radio station that recites a translation of the meanings, around the clock. */
export interface Station {
  id: number;
  /** As MP3Quran names it, for example "Quran translation into English - ...". */
  name: string;
  url: string;
}

/** A recited translation on EveryAyah: one MP3 per ayah. */
export interface TranslationAudio {
  /** EveryAyah's catalogue key. */
  id: number;
  /** As EveryAyah names it, for example "(Urdu) Shamshad Ali Khan". */
  name: string;
  /** Folder under https://everyayah.com/data/ holding the files. */
  subfolder: string;
}
