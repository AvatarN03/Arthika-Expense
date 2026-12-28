import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { useDatabase } from '@/database/database-context';
import {
  createDisplayPreferencesRepository,
  DEFAULT_DISPLAY_PREFERENCES,
  normalizeCurrencyCode,
  normalizeHomeSnapshotTimeline,
  normalizeThemePreference,
  type DisplayPreferences,
  type HomeSnapshotTimeline,
  type ThemePreference,
} from '@/database/repositories/display-preferences';
import { useColorScheme as useSystemColorScheme } from '@/hooks/use-color-scheme';

export type ResolvedColorScheme = 'light' | 'dark';

export type AppPreferencesContextValue = {
  themePreference: ThemePreference;
  resolvedColorScheme: ResolvedColorScheme;
  defaultCurrency: string;
  homeSnapshotTimeline: HomeSnapshotTimeline;
  showHiddenSources: boolean;
  defaultSourceId: string | null;
  defaultPaymentMethod: string | null;
  dataRevision: number;
  isHydrated: boolean;
  preferencesError: string | null;
  setThemePreference: (theme: ThemePreference) => Promise<ThemePreference>;
  setDefaultCurrency: (currencyCode: string) => Promise<string>;
  setHomeSnapshotTimeline: (timeline: HomeSnapshotTimeline) => Promise<HomeSnapshotTimeline>;
  setShowHiddenSources: (show: boolean) => Promise<boolean>;
  setDefaultSourceId: (sourceId: string | null) => Promise<string | null>;
  setDefaultPaymentMethod: (method: string | null) => Promise<string | null>;
  refreshPreferences: () => Promise<DisplayPreferences>;
  notifyDataChanged: () => void;
};

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(null);

/**
 * Provides persisted theme override and default display currency across all screens,
 * tabs, and lock surfaces.
 */
export function AppPreferencesProvider({ children }: { children: ReactNode }) {
  const client = useDatabase();
  const repository = useMemo(() => createDisplayPreferencesRepository(client), [client]);
  const systemScheme = useSystemColorScheme();

  const [preferences, setPreferences] = useState<DisplayPreferences>(DEFAULT_DISPLAY_PREFERENCES);
  const [dataRevision, setDataRevision] = useState(0);
  const [isHydrated, setIsHydrated] = useState(false);
  const [preferencesError, setPreferencesError] = useState<string | null>(null);

  const prefsRef = useRef<DisplayPreferences>(DEFAULT_DISPLAY_PREFERENCES);
  const hasUserChangedRef = useRef(false);
  const writeSeqRef = useRef(0);

  useEffect(() => {
    let active = true;
    hasUserChangedRef.current = false;

    repository
      .get()
      .then((persisted) => {
        if (!active || hasUserChangedRef.current) return;
        prefsRef.current = persisted;
        setPreferences(persisted);
        setPreferencesError(null);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setPreferencesError(
          cause instanceof Error ? cause.message : 'Unable to load display preferences.',
        );
      })
      .finally(() => {
        if (active) setIsHydrated(true);
      });

    return () => {
      active = false;
    };
  }, [repository]);

  const setThemePreference = useCallback(
    async (nextTheme: ThemePreference): Promise<ThemePreference> => {
      const normalized = normalizeThemePreference(nextTheme);
      const previous = prefsRef.current;
      const writeSeq = ++writeSeqRef.current;
      hasUserChangedRef.current = true;

      const optimistic: DisplayPreferences = { ...previous, theme: normalized };
      prefsRef.current = optimistic;
      setPreferences(optimistic);
      setPreferencesError(null);

      try {
        const persisted = await repository.setTheme(normalized);
        if (writeSeqRef.current === writeSeq) {
          const updated: DisplayPreferences = { ...prefsRef.current, theme: persisted };
          prefsRef.current = updated;
          setPreferences(updated);
        }
        return persisted;
      } catch (cause: unknown) {
        if (writeSeqRef.current === writeSeq) {
          prefsRef.current = previous;
          setPreferences(previous);
        }
        const message =
          cause instanceof Error ? cause.message : 'Unable to save theme preference.';
        setPreferencesError(message);
        throw new Error(message);
      }
    },
    [repository],
  );

  const setDefaultCurrency = useCallback(
    async (nextCurrency: string): Promise<string> => {
      const normalized = normalizeCurrencyCode(nextCurrency);
      const previous = prefsRef.current;
      const writeSeq = ++writeSeqRef.current;
      hasUserChangedRef.current = true;

      const optimistic: DisplayPreferences = { ...previous, defaultCurrency: normalized };
      prefsRef.current = optimistic;
      setPreferences(optimistic);
      setPreferencesError(null);

      try {
        const persisted = await repository.setDefaultCurrency(normalized);
        if (writeSeqRef.current === writeSeq) {
          const updated: DisplayPreferences = {
            ...prefsRef.current,
            defaultCurrency: persisted,
          };
          prefsRef.current = updated;
          setPreferences(updated);
        }
        return persisted;
      } catch (cause: unknown) {
        if (writeSeqRef.current === writeSeq) {
          prefsRef.current = previous;
          setPreferences(previous);
        }
        const message =
          cause instanceof Error ? cause.message : 'Unable to save currency preference.';
        setPreferencesError(message);
        throw new Error(message);
      }
    },
    [repository],
  );

  const setHomeSnapshotTimeline = useCallback(
    async (nextTimeline: HomeSnapshotTimeline): Promise<HomeSnapshotTimeline> => {
      const normalized = normalizeHomeSnapshotTimeline(nextTimeline);
      const previous = prefsRef.current;
      const writeSeq = ++writeSeqRef.current;
      hasUserChangedRef.current = true;

      const optimistic: DisplayPreferences = { ...previous, homeSnapshotTimeline: normalized };
      prefsRef.current = optimistic;
      setPreferences(optimistic);
      setPreferencesError(null);

      try {
        const persisted = await repository.setHomeSnapshotTimeline(normalized);
        if (writeSeqRef.current === writeSeq) {
          const updated: DisplayPreferences = {
            ...prefsRef.current,
            homeSnapshotTimeline: persisted,
          };
          prefsRef.current = updated;
          setPreferences(updated);
        }
        return persisted;
      } catch (cause: unknown) {
        if (writeSeqRef.current === writeSeq) {
          prefsRef.current = previous;
          setPreferences(previous);
        }
        const message =
          cause instanceof Error ? cause.message : 'Unable to save timeline preference.';
        setPreferencesError(message);
        throw new Error(message);
      }
    },
    [repository],
  );

  const setShowHiddenSources = useCallback(
    async (show: boolean): Promise<boolean> => {
      const previous = prefsRef.current;
      const writeSeq = ++writeSeqRef.current;
      hasUserChangedRef.current = true;
      const optimistic: DisplayPreferences = { ...previous, showHiddenSources: show };
      prefsRef.current = optimistic;
      setPreferences(optimistic);
      setPreferencesError(null);
      try {
        const persisted = await repository.setShowHiddenSources(show);
        if (writeSeqRef.current === writeSeq) {
          const updated: DisplayPreferences = { ...prefsRef.current, showHiddenSources: persisted };
          prefsRef.current = updated;
          setPreferences(updated);
        }
        return persisted;
      } catch (cause: unknown) {
        if (writeSeqRef.current === writeSeq) {
          prefsRef.current = previous;
          setPreferences(previous);
        }
        const message =
          cause instanceof Error ? cause.message : 'Unable to save source visibility preference.';
        setPreferencesError(message);
        throw new Error(message);
      }
    },
    [repository],
  );

  const setDefaultSourceId = useCallback(
    async (sourceId: string | null): Promise<string | null> => {
      const normalized = sourceId && sourceId.trim() ? sourceId.trim() : null;
      const previous = prefsRef.current;
      const writeSeq = ++writeSeqRef.current;
      hasUserChangedRef.current = true;
      const optimistic: DisplayPreferences = { ...previous, defaultSourceId: normalized };
      prefsRef.current = optimistic;
      setPreferences(optimistic);
      setPreferencesError(null);
      try {
        const persisted = await repository.setDefaultSourceId(normalized);
        if (writeSeqRef.current === writeSeq) {
          const updated: DisplayPreferences = { ...prefsRef.current, defaultSourceId: persisted };
          prefsRef.current = updated;
          setPreferences(updated);
        }
        return persisted;
      } catch (cause: unknown) {
        if (writeSeqRef.current === writeSeq) {
          prefsRef.current = previous;
          setPreferences(previous);
        }
        const message =
          cause instanceof Error ? cause.message : 'Unable to save default money source.';
        setPreferencesError(message);
        throw new Error(message);
      }
    },
    [repository],
  );

  const setDefaultPaymentMethod = useCallback(
    async (method: string | null): Promise<string | null> => {
      const normalized = method && method.trim() ? method.trim() : null;
      const previous = prefsRef.current;
      const writeSeq = ++writeSeqRef.current;
      hasUserChangedRef.current = true;
      const optimistic: DisplayPreferences = { ...previous, defaultPaymentMethod: normalized };
      prefsRef.current = optimistic;
      setPreferences(optimistic);
      setPreferencesError(null);
      try {
        const persisted = await repository.setDefaultPaymentMethod(normalized);
        if (writeSeqRef.current === writeSeq) {
          const updated: DisplayPreferences = {
            ...prefsRef.current,
            defaultPaymentMethod: persisted,
          };
          prefsRef.current = updated;
          setPreferences(updated);
        }
        return persisted;
      } catch (cause: unknown) {
        if (writeSeqRef.current === writeSeq) {
          prefsRef.current = previous;
          setPreferences(previous);
        }
        const message =
          cause instanceof Error ? cause.message : 'Unable to save default payment method.';
        setPreferencesError(message);
        throw new Error(message);
      }
    },
    [repository],
  );

  const refreshPreferences = useCallback(async (): Promise<DisplayPreferences> => {
    const readSeq = ++writeSeqRef.current;
    hasUserChangedRef.current = true;
    try {
      const persisted = await repository.get();
      if (writeSeqRef.current === readSeq) {
        prefsRef.current = persisted;
        setPreferences(persisted);
        setPreferencesError(null);
      }
      return persisted;
    } catch (cause: unknown) {
      setPreferencesError(
        cause instanceof Error ? cause.message : 'Unable to refresh display preferences.',
      );
      return prefsRef.current;
    }
  }, [repository]);

  const notifyDataChanged = useCallback(() => {
    setDataRevision((revision) => revision + 1);
  }, []);

  const resolvedColorScheme: ResolvedColorScheme =
    preferences.theme === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : preferences.theme;

  const value = useMemo<AppPreferencesContextValue>(
    () => ({
      themePreference: preferences.theme,
      resolvedColorScheme,
      defaultCurrency: preferences.defaultCurrency,
      homeSnapshotTimeline: preferences.homeSnapshotTimeline,
      showHiddenSources: preferences.showHiddenSources,
      defaultSourceId: preferences.defaultSourceId,
      defaultPaymentMethod: preferences.defaultPaymentMethod,
      dataRevision,
      isHydrated,
      preferencesError,
      setThemePreference,
      setDefaultCurrency,
      setHomeSnapshotTimeline,
      setShowHiddenSources,
      setDefaultSourceId,
      setDefaultPaymentMethod,
      refreshPreferences,
      notifyDataChanged,
    }),
    [
      preferences,
      resolvedColorScheme,
      dataRevision,
      isHydrated,
      preferencesError,
      setThemePreference,
      setDefaultCurrency,
      setHomeSnapshotTimeline,
      setShowHiddenSources,
      setDefaultSourceId,
      setDefaultPaymentMethod,
      refreshPreferences,
      notifyDataChanged,
    ],
  );

  return <AppPreferencesContext value={value}>{children}</AppPreferencesContext>;
}

/** Reads persisted appearance & currency preferences inside `AppPreferencesProvider`. */
export function useAppPreferences(): AppPreferencesContextValue {
  const context = useContext(AppPreferencesContext);
  if (!context) {
    throw new Error('useAppPreferences must be used inside an AppPreferencesProvider.');
  }
  return context;
}

/**
 * Resolves the effective `'light' | 'dark'` color scheme, honoring any persisted
 * theme override or falling back safely to the OS scheme before hydration.
 */
export function useResolvedColorScheme(): ResolvedColorScheme {
  const context = useContext(AppPreferencesContext);
  const systemScheme = useSystemColorScheme();
  if (context) {
    return context.resolvedColorScheme;
  }
  return systemScheme === 'dark' ? 'dark' : 'light';
}
