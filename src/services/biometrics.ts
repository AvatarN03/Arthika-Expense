import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

import { createBiometricsService } from './biometrics-core';

/**
 * Central device biometric authentication service with safe web and unavailable fallbacks.
 */
export const biometricsService = createBiometricsService({
  isPlatformSupported: () => Platform.OS !== 'web',
  hasHardware: () => LocalAuthentication.hasHardwareAsync(),
  isEnrolled: () => LocalAuthentication.isEnrolledAsync(),
  supportedAuthenticationTypes: () => LocalAuthentication.supportedAuthenticationTypesAsync(),
  authenticate: (options) => LocalAuthentication.authenticateAsync(options),
});

export type {
  BiometricAuthOutcome,
  BiometricKind,
  BiometricsService,
  BiometricStatus,
} from './biometrics-core';
