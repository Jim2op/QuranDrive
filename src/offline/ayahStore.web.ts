/**
 * The browser's Cache Storage stands in for the phone's files, so translation downloads can be
 * tried in the web prototype. Each ayah is stored under a made-up address of its own; the real
 * file comes from EveryAyah, which allows browsers to fetch it.
 */
const cacheName = (audioId: number) => `qurandrive-translation-${audioId}`;
const key = (audioId: number, surahId: number, ayah: number) =>
  `https://qurandrive.invalid/translation/${audioId}/${surahId}/${ayah}.mp3`;

let controller = new AbortController();
/** Object URLs handed to the player last time. Freed when the next surah is loaded. */
let issued: string[] = [];

export async function hasAyah(audioId: number, surahId: number, ayah: number) {
  const cache = await caches.open(cacheName(audioId));
  return (await cache.match(key(audioId, surahId, ayah))) !== undefined;
}

export async function saveAyah(
  audioId: number,
  surahId: number,
  ayah: number,
  url: string,
) {
  const response = await fetch(url, { signal: controller.signal });
  if (!response.ok)
    throw new Error(`Download failed (HTTP ${response.status})`);
  const body = await response.blob();
  const expected = Number(response.headers.get('Content-Length') ?? 0);
  if (body.size === 0 || (expected > 0 && body.size !== expected))
    throw new Error('Download was incomplete');
  const cache = await caches.open(cacheName(audioId));
  await cache.put(
    key(audioId, surahId, ayah),
    new Response(body, { headers: { 'Content-Type': 'audio/mpeg' } }),
  );
}

export async function removeAyahs(
  audioId: number,
  surahId: number,
  ayahs: readonly number[],
) {
  const cache = await caches.open(cacheName(audioId));
  for (const ayah of ayahs) await cache.delete(key(audioId, surahId, ayah));
}

export async function localAyahUrls(
  audioId: number,
  surahId: number,
  ayahs: readonly number[],
) {
  const cache = await caches.open(cacheName(audioId));
  const urls = await Promise.all(
    ayahs.map(async ayah => {
      const response = await cache.match(key(audioId, surahId, ayah));
      return response ? URL.createObjectURL(await response.blob()) : undefined;
    }),
  );
  issued.forEach(url => URL.revokeObjectURL(url));
  issued = urls.filter((url): url is string => url !== undefined);
  return urls;
}

export function stopSaving() {
  controller.abort();
  controller = new AbortController();
}
