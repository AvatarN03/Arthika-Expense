import { Image } from 'expo-image';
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
import { AppState, StyleSheet } from 'react-native';

import { LockScreen } from '@/components/security/lock-screen';
import { ThemedView } from '@/components/themed-view';
import { AppStartupLoader, resetStartupLoaderEpoch } from '@/components/ui/app-startup-loader';
import {
  DEFAULT_AUTO_LOCK_POLICY,
  shouldLockOnResume,
  type AutoLockPolicy,
  type PinLength,
} from '@/domain/app-lock';
import { useResolvedColorScheme } from '@/contexts/app-preferences-context';
import {
  biometricsService,
  type BiometricAuthOutcome,
  type BiometricStatus,
} from '@/services/biometrics';
import { pinStorageService } from '@/services/pin-storage';

const STARTUP_LOADER_MIN_MS = 1250;
const UNLOCK_LOADER_MS = 1250;

const DEFAULT_BIOMETRIC_STATUS: BiometricStatus = {
  supported: false,
  enrolled: false,
  available: false,
  types: [],
  label: 'Checking…',
};

export type AppLockContextValue = {
  isSupported: boolean;
  hasPin: boolean;
  pinLength: PinLength | null;
  biometricsEnabled: boolean;
  biometricStatus: BiometricStatus;
  autoLockPolicy: AutoLockPolicy;
  isLocked: boolean;
  setupPin: (pin: string) => Promise<void>;
  verifyPin: (pin: string) => Promise<boolean>;
  changePin: (currentPin: string, nextPin: string) => Promise<void>;
  disablePin: (currentPin: string) => Promise<void>;
  setBiometricsEnabled: (enabled: boolean) => Promise<{ ok: boolean; message?: string }>;
  setAutoLockPolicy: (policy: AutoLockPolicy) => Promise<void>;
  lockNow: () => void;
  refreshBiometricStatus: () => Promise<void>;
};

const AppLockContext = createContext<AppLockContextValue | null>(null);

export function AppLockProvider({ children }: { children: ReactNode }) {
  const scheme = useResolvedColorScheme();
  const [isHydrated, setIsHydrated] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [pinLength, setPinLength] = useState<PinLength | null>(null);
  const [biometricsEnabled, setBiometricsEnabledState] = useState(false);
  const [biometricStatus, setBiometricStatus] = useState<BiometricStatus>(
    DEFAULT_BIOMETRIC_STATUS,
  );
  const [autoLockPolicy, setAutoLockPolicyState] = useState<AutoLockPolicy>(
    DEFAULT_AUTO_LOCK_POLICY,
  );
  const [isLocked, setIsLocked] = useState(false);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [appState, setAppState] = useState<string>(AppState.currentState ?? 'active');
  const [isBiometricPromptActive, setIsBiometricPromptActive] = useState(false);

  const backgroundedAtMsRef = useRef<number | null>(null);
  const suppressAutoLockRef = useRef(false);
  const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (unlockTimerRef.current) {
        clearTimeout(unlockTimerRef.current);
      }
    };
  }, []);

  const finishUnlockWithLoader = useCallback(() => {
    backgroundedAtMsRef.current = null;
    resetStartupLoaderEpoch();
    setIsUnlocking(true);
    setIsLocked(false);
    if (unlockTimerRef.current) {
      clearTimeout(unlockTimerRef.current);
    }
    unlockTimerRef.current = setTimeout(() => {
      unlockTimerRef.current = null;
      setIsUnlocking(false);
    }, UNLOCK_LOADER_MS);
  }, []);

  useEffect(() => {
    let active = true;
    const minDelay = new Promise<void>((resolve) => {
      setTimeout(resolve, STARTUP_LOADER_MIN_MS);
    });
    Promise.all([pinStorageService.getStatus(), biometricsService.getStatus(), minDelay])
      .then(([pinStatus, bioStatus]) => {
        if (!active) return;
        setIsSupported(pinStatus.supported);
        setHasPin(pinStatus.hasPin);
        setPinLength(pinStatus.pinLength);
        setBiometricsEnabledState(pinStatus.biometricsEnabled);
        setAutoLockPolicyState(pinStatus.autoLockPolicy);
        setBiometricStatus(bioStatus);
        setIsLocked(pinStatus.supported && pinStatus.hasPin);
      })
      .catch(() => {
        if (!active) return;
        setIsSupported(false);
        setHasPin(false);
        setPinLength(null);
        setBiometricsEnabledState(false);
        setAutoLockPolicyState(DEFAULT_AUTO_LOCK_POLICY);
        setBiometricStatus({
          supported: false,
          enrolled: false,
          available: false,
          types: [],
          label: 'Unavailable on this device',
        });
        setIsLocked(false);
      })
      .finally(() => {
        if (active) setIsHydrated(true);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      setAppState(nextState);

      if (!hasPin || suppressAutoLockRef.current) {
        if (nextState === 'active') {
          backgroundedAtMsRef.current = null;
        }
        return;
      }

      if (nextState === 'background') {
        if (!isLocked) {
          backgroundedAtMsRef.current = Date.now();
          if (autoLockPolicy === 'immediately') {
            setIsLocked(true);
          }
        }
        return;
      }

      if (nextState === 'active') {
        const shouldLock = shouldLockOnResume({
          hasPin,
          isLocked,
          policy: autoLockPolicy,
          backgroundedAtMs: backgroundedAtMsRef.current,
          resumedAtMs: Date.now(),
        });
        backgroundedAtMsRef.current = null;
        if (shouldLock) {
          setIsLocked(true);
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [hasPin, isLocked, autoLockPolicy]);

  const refreshBiometricStatus = useCallback(async () => {
    const bioStatus = await biometricsService.getStatus();
    setBiometricStatus(bioStatus);
  }, []);

  const unlockWithPin = useCallback(async (pin: string): Promise<boolean> => {
    const ok = await pinStorageService.verifyPin(pin);
    if (ok) {
      finishUnlockWithLoader();
    }
    return ok;
  }, [finishUnlockWithLoader]);

  const unlockWithBiometrics = useCallback(async (): Promise<BiometricAuthOutcome> => {
    suppressAutoLockRef.current = true;
    setIsBiometricPromptActive(true);
    try {
      const outcome = await biometricsService.authenticate('Unlock ARTHIKA');
      if (outcome.status === 'success') {
        finishUnlockWithLoader();
      } else if (outcome.status === 'unavailable') {
        const latest = await biometricsService.getStatus();
        setBiometricStatus(latest);
      }
      return outcome;
    } finally {
      suppressAutoLockRef.current = false;
      setIsBiometricPromptActive(false);
    }
  }, [finishUnlockWithLoader]);

  const setupPin = useCallback(async (pin: string): Promise<void> => {
    const result = await pinStorageService.setupPin(pin);
    backgroundedAtMsRef.current = null;
    setHasPin(true);
    setPinLength(result.pinLength);
    setIsLocked(false);
  }, []);

  const verifyPin = useCallback(
    (pin: string): Promise<boolean> => pinStorageService.verifyPin(pin),
    [],
  );

  const changePin = useCallback(async (currentPin: string, nextPin: string): Promise<void> => {
    const result = await pinStorageService.changePin(currentPin, nextPin);
    setPinLength(result.pinLength);
  }, []);

  const disablePin = useCallback(async (currentPin: string): Promise<void> => {
    await pinStorageService.disablePin(currentPin);
    backgroundedAtMsRef.current = null;
    setHasPin(false);
    setPinLength(null);
    setBiometricsEnabledState(false);
    setAutoLockPolicyState(DEFAULT_AUTO_LOCK_POLICY);
    setIsLocked(false);
  }, []);

  const setBiometricsEnabled = useCallback(
    async (enabled: boolean): Promise<{ ok: boolean; message?: string }> => {
      if (!enabled) {
        await pinStorageService.setBiometricsEnabled(false);
        setBiometricsEnabledState(false);
        return { ok: true };
      }

      const bioStatus = await biometricsService.getStatus();
      setBiometricStatus(bioStatus);
      if (!bioStatus.available) {
        return {
          ok: false,
          message:
            bioStatus.supported && !bioStatus.enrolled
              ? 'No biometrics are enrolled in device settings yet.'
              : 'Biometric authentication is not available on this device.',
        };
      }

      suppressAutoLockRef.current = true;
      setIsBiometricPromptActive(true);
      try {
        const auth = await biometricsService.authenticate(
          'Confirm biometrics to unlock ARTHIKA',
        );
        if (auth.status === 'success') {
          await pinStorageService.setBiometricsEnabled(true);
          setBiometricsEnabledState(true);
          return { ok: true };
        }
        if (auth.status === 'cancelled') {
          return { ok: false };
        }
        return { ok: false, message: auth.message };
      } finally {
        suppressAutoLockRef.current = false;
        setIsBiometricPromptActive(false);
      }
    },
    [],
  );

  const setAutoLockPolicy = useCallback(async (policy: AutoLockPolicy): Promise<void> => {
    const saved = await pinStorageService.setAutoLockPolicy(policy);
    setAutoLockPolicyState(saved);
  }, []);

  const lockNow = useCallback(() => {
    if (!hasPin) return;
    backgroundedAtMsRef.current = null;
    setIsLocked(true);
  }, [hasPin]);

  const value = useMemo<AppLockContextValue>(
    () => ({
      isSupported,
      hasPin,
      pinLength,
      biometricsEnabled,
      biometricStatus,
      autoLockPolicy,
      isLocked,
      setupPin,
      verifyPin,
      changePin,
      disablePin,
      setBiometricsEnabled,
      setAutoLockPolicy,
      lockNow,
      refreshBiometricStatus,
    }),
    [
      isSupported,
      hasPin,
      pinLength,
      biometricsEnabled,
      biometricStatus,
      autoLockPolicy,
      isLocked,
      setupPin,
      verifyPin,
      changePin,
      disablePin,
      setBiometricsEnabled,
      setAutoLockPolicy,
      lockNow,
      refreshBiometricStatus,
    ],
  );

  if (!isHydrated) {
    return <AppStartupLoader />;
  }

  if (isUnlocking) {
    return <AppStartupLoader caption="Unlocking your expenses" />;
  }

  if (isLocked && pinLength !== null) {
    const canUseBiometrics = biometricsEnabled && biometricStatus.available;
    return (
      <AppLockContext value={value}>
        <LockScreen
          pinLength={pinLength}
          biometricsAvailable={canUseBiometrics}
          biometricLabel={biometricStatus.label}
          onVerifyPin={unlockWithPin}
          onUnlockWithBiometrics={canUseBiometrics ? unlockWithBiometrics : undefined}
        />
      </AppLockContext>
    );
  }

  const showBackgroundShield =
    hasPin && appState !== 'active' && !isBiometricPromptActive;

  return (
    <AppLockContext value={value}>
      {children}
      {showBackgroundShield && (
        <ThemedView style={[StyleSheet.absoluteFill, styles.privacyShield]}>
          <Image
            source={
              scheme === 'dark'
                ? require('@/assets/images/arthika-logo-horizontal-reversed.png')
                : require('@/assets/images/arthika-logo-horizontal-color.png')
            }
            contentFit="contain"
            style={styles.shieldLogo}
            accessibilityLabel="ARTHIKA"
          />
        </ThemedView>
      )}
    </AppLockContext>
  );
}

export function useAppLock(): AppLockContextValue {
  const context = useContext(AppLockContext);
  if (!context) {
    throw new Error('useAppLock must be used inside an AppLockProvider.');
  }
  return context;
}

const styles = StyleSheet.create({
  privacyShield: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  shieldLogo: {
    width: 160,
    height: 42,
  },
});
