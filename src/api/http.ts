import axios from 'axios';
import { EVERYAYAH_CATALOGUE } from './everyAyahHost';

export const quranCom = axios.create({
  baseURL: 'https://api.quran.com/api/v4',
  timeout: 15_000,
  headers: { Accept: 'application/json' },
});

export const mp3Quran = axios.create({
  baseURL: 'https://mp3quran.net/api/v3',
  timeout: 15_000,
  headers: { Accept: 'application/json' },
});

/** Ayah-by-ayah audio, including recited translations. Only used for translation audio. */
export const everyAyah = axios.create({
  baseURL: EVERYAYAH_CATALOGUE,
  timeout: 15_000,
});
