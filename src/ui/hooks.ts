import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { observable } from '../storage/observable';

export const useObservable = <T>(store: ReturnType<typeof observable<T>>): T =>
  useSyncExternalStore(store.subscribe, store.get);

export function useLoad<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T; failed: boolean }>({
    failed: false,
  });
  const reload = useCallback(() => {
    setState({ failed: false });
    load().then(
      data => setState({ data, failed: false }),
      error => {
        console.warn(error);
        setState({ failed: true });
      },
    );
  }, [load]);
  useEffect(reload, [reload]);
  return { ...state, reload };
}
