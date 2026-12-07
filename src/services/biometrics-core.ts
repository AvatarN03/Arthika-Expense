export type BiometricKind = 'fingerprint' | 'facial' | 'iris';

export type BiometricStatus = {
  supported: boolean;
  enrolled: boolean;
  available: boolean;
  types: BiometricKind[];
  label: string;
};

export type BiometricAuthOutcome =
  | { status: 'success' }
  | { status: 'cancelled' }
  | { status: 'unavailable'; message: string }
  | { status: 'failed'; message: string };

export type BiometricsAdapter = {
  isPlatformSupported: () => boolean;
  hasHardware: () => Promise<boolean>;
  isEnrolled: () => Promise<boolean>;
  supportedAuthenticationTypes: () => Promise<number[]>;
  authenticate: (options: {
    promptMessage: string;
    cancelLabel: string;
    disableDeviceFallback: boolean;
  }) => Promise<{ success: boolean; error?: string }>;
};

export type BiometricsService = {
  getStatus: () => Promise<BiometricStatus>;
  authenticate: (promptMessage?: string) => Promise<BiometricAuthOutcome>;
};

// Matches Expo LocalAuthentication.AuthenticationType numeric values:
// 1 = FINGERPRINT, 2 = FACIAL_RECOGNITION, 3 = IRIS.
function mapAuthTypes(rawTypes: readonly number[]): BiometricKind[] {
  const kinds: BiometricKind[] = [];
  if (rawTypes.includes(1)) kinds.push('fingerprint');
  if (rawTypes.includes(2)) kinds.push('facial');
  if (rawTypes.includes(3)) kinds.push('iris');
  return kinds;
}

function formatBiometricLabel(
  supported: boolean,
  enrolled: boolean,
  kinds: readonly BiometricKind[],
): string {
  if (!supported) return 'Unavailable on this device';
  if (!enrolled) return 'Not set up in device settings';
  if (kinds.includes('facial') && kinds.includes('fingerprint')) {
    return 'Face or fingerprint unlock';
  }
  if (kinds.includes('facial')) return 'Face unlock';
  if (kinds.includes('fingerprint')) return 'Fingerprint unlock';
  if (kinds.includes('iris')) return 'Iris unlock';
  return 'Biometric unlock';
}

const CANCEL_ERRORS = new Set([
  'user_cancel',
  'system_cancel',
  'app_cancel',
  'user_fallback',
]);

const UNAVAILABLE_ERRORS = new Set([
  'not_available',
  'not_enrolled',
  'passcode_not_set',
]);

export function createBiometricsService(adapter: BiometricsAdapter): BiometricsService {
  async function getStatus(): Promise<BiometricStatus> {
    if (!adapter.isPlatformSupported()) {
      return {
        supported: false,
        enrolled: false,
        available: false,
        types: [],
        label: 'Mobile only',
      };
    }

    try {
      const supported = await adapter.hasHardware();
      if (!supported) {
        return {
          supported: false,
          enrolled: false,
          available: false,
          types: [],
          label: formatBiometricLabel(false, false, []),
        };
      }

      const [enrolled, rawTypes] = await Promise.all([
        adapter.isEnrolled(),
        adapter.supportedAuthenticationTypes().catch(() => []),
      ]);
      const types = mapAuthTypes(rawTypes);

      return {
        supported: true,
        enrolled,
        available: enrolled,
        types,
        label: formatBiometricLabel(true, enrolled, types),
      };
    } catch {
      return {
        supported: false,
        enrolled: false,
        available: false,
        types: [],
        label: 'Unavailable on this device',
      };
    }
  }

  async function authenticate(promptMessage = 'Unlock ARTHIKA'): Promise<BiometricAuthOutcome> {
    const status = await getStatus();
    if (!status.supported) {
      return {
        status: 'unavailable',
        message: 'Biometric authentication is not supported on this device.',
      };
    }
    if (!status.enrolled) {
      return {
        status: 'unavailable',
        message: 'No biometrics are enrolled in your device settings. Use your PIN instead.',
      };
    }

    try {
      const result = await adapter.authenticate({
        promptMessage,
        cancelLabel: 'Use PIN',
        disableDeviceFallback: true,
      });

      if (result.success) {
        return { status: 'success' };
      }

      const code = result.error ?? 'unknown';
      if (CANCEL_ERRORS.has(code)) {
        return { status: 'cancelled' };
      }
      if (UNAVAILABLE_ERRORS.has(code)) {
        return {
          status: 'unavailable',
          message: 'Biometric unlock is unavailable right now. Use your PIN instead.',
        };
      }
      if (code === 'lockout') {
        return {
          status: 'failed',
          message: 'Too many biometric attempts. Use your PIN to unlock.',
        };
      }
      return {
        status: 'failed',
        message: 'Biometric unlock failed. Try again or use your PIN.',
      };
    } catch {
      return {
        status: 'failed',
        message: 'Unable to start biometric prompt. Use your PIN instead.',
      };
    }
  }

  return {
    getStatus,
    authenticate,
  };
}
