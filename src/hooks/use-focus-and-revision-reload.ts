import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

/**
 * Loads screen data on focus and re-loads whenever `dataRevision` increments while focused.
 * Passes an `isCancelled` callback so async loaders can drop stale completions.
 */
export function useFocusAndRevisionReload(
  loadFn: (isCancelled: () => boolean) => Promise<void> | void,
  dataRevision: number,
): void {
  const isFocusedRef = useRef(false);
  const lastRevisionRef = useRef(dataRevision);

  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      let active = true;
      void loadFn(() => !active);
      return () => {
        active = false;
        isFocusedRef.current = false;
      };
    }, [loadFn]),
  );

  useEffect(() => {
    if (lastRevisionRef.current === dataRevision) return;
    lastRevisionRef.current = dataRevision;
    if (!isFocusedRef.current) return;
    let active = true;
    void loadFn(() => !active);
    return () => {
      active = false;
    };
  }, [dataRevision, loadFn]);
}
