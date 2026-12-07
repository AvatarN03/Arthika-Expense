import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { createPinStorageService } from './pin-storage-core';

const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/**
 * Central hardware-backed PIN storage service using Expo SecureStore and Expo Crypto.
 */
export const pinStorageService = createPinStorageService({
  store: {
    isAvailable: () => SecureStore.isAvailableAsync(),
    getItem: (key) => SecureStore.getItemAsync(key, SECURE_STORE_OPTIONS),
    setItem: (key, value) => SecureStore.setItemAsync(key, value, SECURE_STORE_OPTIONS),
    deleteItem: (key) => SecureStore.deleteItemAsync(key, SECURE_STORE_OPTIONS),
  },
  crypto: {
    getRandomBytes: (byteCount) => Crypto.getRandomBytesAsync(byteCount),
    sha256Hex: (input) =>
      Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input),
  },
});

export type { PinLockStatus, PinStorageService } from './pin-storage-core';
