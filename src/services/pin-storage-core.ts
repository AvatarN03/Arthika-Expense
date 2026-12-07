import {
  createPinCredential,
  DEFAULT_AUTO_LOCK_POLICY,
  isAutoLockPolicy,
  parseAutoLockPolicy,
  parseStoredPinCredential,
  validatePinFormat,
  verifyPinCredential,
  type AutoLockPolicy,
  type CryptoHashProvider,
  type PinLength,
  type StoredPinCredential,
} from '../domain/app-lock';

export const PIN_STORAGE_KEY = 'arthika.app_lock.pin_v1';
export const BIOMETRICS_STORAGE_KEY = 'arthika.app_lock.biometrics_v1';
export const AUTO_LOCK_STORAGE_KEY = 'arthika.app_lock.auto_lock_v1';

export type SecureKeyValueStore = {
  isAvailable: () => Promise<boolean>;
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  deleteItem: (key: string) => Promise<void>;
};

export type PinLockStatus = {
  supported: boolean;
  hasPin: boolean;
  pinLength: PinLength | null;
  biometricsEnabled: boolean;
  autoLockPolicy: AutoLockPolicy;
};

export type PinStorageService = {
  isSupported: () => Promise<boolean>;
  getStatus: () => Promise<PinLockStatus>;
  setupPin: (pin: string) => Promise<{ pinLength: PinLength }>;
  verifyPin: (pin: string) => Promise<boolean>;
  changePin: (currentPin: string, nextPin: string) => Promise<{ pinLength: PinLength }>;
  disablePin: (currentPin: string) => Promise<void>;
  setBiometricsEnabled: (enabled: boolean) => Promise<boolean>;
  setAutoLockPolicy: (policy: AutoLockPolicy) => Promise<AutoLockPolicy>;
};

export function createPinStorageService({
  store,
  crypto,
}: {
  store: SecureKeyValueStore;
  crypto: CryptoHashProvider;
}): PinStorageService {
  async function requireSupported(): Promise<void> {
    const available = await store.isAvailable();
    if (!available) {
      throw new Error('Secure PIN storage is only available on mobile devices.');
    }
  }

  async function readCredential(): Promise<StoredPinCredential | null> {
    const raw = await store.getItem(PIN_STORAGE_KEY);
    return parseStoredPinCredential(raw);
  }

  async function requireVerifiedExisting(currentPin: string): Promise<void> {
    const existing = await readCredential();
    if (!existing) {
      throw new Error('App lock PIN is not set up.');
    }
    const ok = await verifyPinCredential(currentPin, existing, crypto);
    if (!ok) {
      throw new Error('Current PIN is incorrect.');
    }
  }

  return {
    isSupported: () => store.isAvailable(),

    async getStatus(): Promise<PinLockStatus> {
      const supported = await store.isAvailable();
      if (!supported) {
        return {
          supported: false,
          hasPin: false,
          pinLength: null,
          biometricsEnabled: false,
          autoLockPolicy: DEFAULT_AUTO_LOCK_POLICY,
        };
      }
      const [credential, rawBiometrics, rawPolicy] = await Promise.all([
        readCredential(),
        store.getItem(BIOMETRICS_STORAGE_KEY),
        store.getItem(AUTO_LOCK_STORAGE_KEY),
      ]);
      const hasPin = credential !== null;
      return {
        supported: true,
        hasPin,
        pinLength: credential?.pinLength ?? null,
        biometricsEnabled: hasPin && rawBiometrics === '1',
        autoLockPolicy: hasPin ? parseAutoLockPolicy(rawPolicy) : DEFAULT_AUTO_LOCK_POLICY,
      };
    },

    async setupPin(pin: string): Promise<{ pinLength: PinLength }> {
      await requireSupported();
      const valid = validatePinFormat(pin);
      const credential = await createPinCredential(valid, crypto);
      await store.setItem(PIN_STORAGE_KEY, JSON.stringify(credential));
      return { pinLength: credential.pinLength };
    },

    async verifyPin(pin: string): Promise<boolean> {
      await requireSupported();
      const credential = await readCredential();
      if (!credential) {
        return false;
      }
      return verifyPinCredential(pin, credential, crypto);
    },

    async changePin(currentPin: string, nextPin: string): Promise<{ pinLength: PinLength }> {
      await requireSupported();
      await requireVerifiedExisting(currentPin);
      const validNext = validatePinFormat(nextPin);
      const credential = await createPinCredential(validNext, crypto);
      await store.setItem(PIN_STORAGE_KEY, JSON.stringify(credential));
      return { pinLength: credential.pinLength };
    },

    async disablePin(currentPin: string): Promise<void> {
      await requireSupported();
      await requireVerifiedExisting(currentPin);
      await store.deleteItem(PIN_STORAGE_KEY);
      await store.deleteItem(BIOMETRICS_STORAGE_KEY);
      await store.deleteItem(AUTO_LOCK_STORAGE_KEY);
    },

    async setBiometricsEnabled(enabled: boolean): Promise<boolean> {
      await requireSupported();
      if (enabled) {
        const existing = await readCredential();
        if (!existing) {
          throw new Error('Set up an app lock PIN before enabling biometrics.');
        }
      }
      await store.setItem(BIOMETRICS_STORAGE_KEY, enabled ? '1' : '0');
      return enabled;
    },

    async setAutoLockPolicy(policy: AutoLockPolicy): Promise<AutoLockPolicy> {
      await requireSupported();
      if (!isAutoLockPolicy(policy)) {
        throw new Error('Invalid auto-lock timeout policy.');
      }
      const existing = await readCredential();
      if (!existing) {
        throw new Error('Set up an app lock PIN before setting auto-lock.');
      }
      await store.setItem(AUTO_LOCK_STORAGE_KEY, policy);
      return policy;
    },
  };
}
