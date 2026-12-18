import { readJson, writeJson } from './json';
import { observable } from './observable';

const KEY = 'favourites';

/** Recitation ids starred on the phone. They are listed first in the car. */
export const favourites = observable<readonly number[]>([]);

const loading = readJson<number[]>(KEY).then(saved => {
  if (saved) favourites.set(saved);
});

export const loadFavourites = () => loading;

export async function toggleFavourite(recitationId: number) {
  await loading;
  const current = favourites.get();
  favourites.set(
    current.includes(recitationId)
      ? current.filter(id => id !== recitationId)
      : [...current, recitationId],
  );
  await writeJson(KEY, favourites.get());
}
