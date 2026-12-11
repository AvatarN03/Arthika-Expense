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
import { StyleSheet } from 'react-native';

import { ThemedView } from '@/components/themed-view';
import { useDatabase } from '@/database/database-provider';
import {
  createPrivacyPreferencesRepository,
  DEFAULT_PRIVACY_ENABLED,
} from '@/database/repositories/privacy-preferences';
import {
  formatCompactDisplayMinor,
  formatDisplayMinor,
  formatSignedDisplayMinor,
} from '@/lib/money';

export type PrivacyContextValue = {
  isPrivacyEnabled: boolean;
  isHydrated: boolean;
  privacyError: string | null;
  setPrivacyEnabled: (enabled: boolean) => void;
  togglePrivacy: () => void;
  refreshPrivacy: () => Promise<boolean>;
  formatAmount: (minor: number, currencyCode: string) => string;
  formatCompactAmount: (minor: number, currencyCode: string) => string;
  formatSignedAmount: (minor: number, currencyCode: string, sign?: string) => string;
};

const PrivacyContext = createContext<PrivacyContextValue | null>(null);

export function PrivacyProvider({
  initialEnabled,
  children,
}: {
  initialEnabled?: boolean;
  children: ReactNode;
}) {
  const client = useDatabase();
  const repository = useMemo(() => createPrivacyPreferencesRepository(client), [client]);

  const [isPrivacyEnabled, setIsPrivacyEnabled] = useState(
    initialEnabled ?? DEFAULT_PRIVACY_ENABLED,
  );
  const [isHydrated, setIsHydrated] = useState(initialEnabled !== undefined);
  const [privacyError, setPrivacyError] = useState<string | null>(null);

  const currentRef = useRef(initialEnabled ?? DEFAULT_PRIVACY_ENABLED);
  const hasUserChangedRef = useRef(false);
  const writeSeqRef = useRef(0);

  useEffect(() => {
    if (initialEnabled !== undefined) {
      return;
    }

    let active = true;
    hasUserChangedRef.current = false;

    repository
      .get()
      .then((persisted) => {
        if (!active || hasUserChangedRef.current) return;
        currentRef.current = persisted;
        setIsPrivacyEnabled(persisted);
        setPrivacyError(null);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setPrivacyError(
          cause instanceof Error ? cause.message : 'Unable to load privacy preference.',
        );
      })
      .finally(() => {
        if (active) setIsHydrated(true);
      });

    return () => {
      active = false;
    };
  }, [initialEnabled, repository]);

  const applyAndPersist = useCallback(
    (next: boolean) => {
      const previous = currentRef.current;
      hasUserChangedRef.current = true;
      currentRef.current = next;
      setIsPrivacyEnabled(next);
      setPrivacyError(null);

      const writeId = ++writeSeqRef.current;
      void repository.setEnabled(next).catch((cause: unknown) => {
        if (writeId !== writeSeqRef.current) return;
        currentRef.current = previous;
        setIsPrivacyEnabled(previous);
        setPrivacyError(
          cause instanceof Error ? cause.message : 'Unable to save privacy preference.',
        );
      });
    },
    [repository],
  );

  const setPrivacyEnabled = useCallback(
    (enabled: boolean) => {
      applyAndPersist(enabled);
    },
    [applyAndPersist],
  );

  const togglePrivacy = useCallback(() => {
    applyAndPersist(!currentRef.current);
  }, [applyAndPersist]);

  const refreshPrivacy = useCallback(async (): Promise<boolean> => {
    const persisted = await repository.get();
    currentRef.current = persisted;
    setIsPrivacyEnabled(persisted);
    setPrivacyError(null);
    return persisted;
  }, [repository]);

  const formatAmount = useCallback(
    (minor: number, currencyCode: string) =>
      formatDisplayMinor(minor, currencyCode, isPrivacyEnabled),
    [isPrivacyEnabled],
  );

  const formatCompactAmount = useCallback(
    (minor: number, currencyCode: string) =>
      formatCompactDisplayMinor(minor, currencyCode, isPrivacyEnabled),
    [isPrivacyEnabled],
  );

  const formatSignedAmount = useCallback(
    (minor: number, currencyCode: string, sign = '') =>
      formatSignedDisplayMinor(minor, currencyCode, sign, isPrivacyEnabled),
    [isPrivacyEnabled],
  );

  const value = useMemo<PrivacyContextValue>(
    () => ({
      isPrivacyEnabled,
      isHydrated,
      privacyError,
      setPrivacyEnabled,
      togglePrivacy,
      refreshPrivacy,
      formatAmount,
      formatCompactAmount,
      formatSignedAmount,
    }),
    [
      isPrivacyEnabled,
      isHydrated,
      privacyError,
      setPrivacyEnabled,
      togglePrivacy,
      refreshPrivacy,
      formatAmount,
      formatCompactAmount,
      formatSignedAmount,
    ],
  );

  if (!isHydrated) {
    // Hold child rendering briefly until SQLite returns the persisted preference
    // so balances never flash unmasked before Privacy Mode takes effect.
    return <ThemedView style={styles.placeholder} />;
  }

  return <PrivacyContext value={value}>{children}</PrivacyContext>;
}

export function usePrivacy(): PrivacyContextValue {
  const context = useContext(PrivacyContext);
  if (!context) {
    throw new Error('usePrivacy must be used inside a PrivacyProvider.');
  }
  return context;
}

const styles = StyleSheet.create({
  placeholder: { flex: 1 },
});
