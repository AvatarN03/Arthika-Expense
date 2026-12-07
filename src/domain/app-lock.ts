export const ALLOWED_PIN_LENGTHS = [4, 6] as const;
export type PinLength = (typeof ALLOWED_PIN_LENGTHS)[number];

export const AUTO_LOCK_POLICIES = ['immediately', '30s', '1m', '5m'] as const;
export type AutoLockPolicy = (typeof AUTO_LOCK_POLICIES)[number];
export const DEFAULT_AUTO_LOCK_POLICY: AutoLockPolicy = '5m';

export const AUTO_LOCK_TIMEOUT_MS: Record<AutoLockPolicy, number> = {
  immediately: 0,
  '30s': 30_000,
  '1m': 60_000,
  '5m': 300_000,
};

export const AUTO_LOCK_LABELS: Record<AutoLockPolicy, string> = {
  immediately: 'Immediately',
  '30s': '30 seconds',
  '1m': '1 minute',
  '5m': '5 minutes',
};

export function isAutoLockPolicy(value: unknown): value is AutoLockPolicy {
  return (
    typeof value === 'string' &&
    (AUTO_LOCK_POLICIES as readonly string[]).includes(value)
  );
}

export function parseAutoLockPolicy(raw: string | null | undefined): AutoLockPolicy {
  return isAutoLockPolicy(raw) ? raw : DEFAULT_AUTO_LOCK_POLICY;
}

export function shouldLockOnResume(input: {
  hasPin: boolean;
  isLocked: boolean;
  policy: AutoLockPolicy;
  backgroundedAtMs: number | null;
  resumedAtMs: number;
}): boolean {
  if (!input.hasPin) return false;
  if (input.isLocked) return true;
  if (input.backgroundedAtMs === null) return false;
  if (input.policy === 'immediately') return true;
  if (input.resumedAtMs < input.backgroundedAtMs) return true;
  return input.resumedAtMs - input.backgroundedAtMs >= AUTO_LOCK_TIMEOUT_MS[input.policy];
}

export const PIN_SALT_BYTES = 16;
export const DEFAULT_PIN_HASH_ITERATIONS = 500;

export type CryptoHashProvider = {
  getRandomBytes: (byteCount: number) => Promise<Uint8Array>;
  sha256Hex: (input: string) => Promise<string>;
};

export type StoredPinCredential = {
  version: 1;
  algorithm: 'sha256-iterated';
  pinLength: PinLength;
  saltHex: string;
  iterations: number;
  hashHex: string;
  updatedAt: string;
};

export function isPinLength(value: unknown): value is PinLength {
  return value === 4 || value === 6;
}

/**
 * Validates that a PIN is a 4- or 6-digit numeric string.
 */
export function validatePinFormat(pin: unknown, expectedLength?: PinLength): string {
  if (typeof pin !== 'string') {
    throw new Error('PIN must be a 4- or 6-digit number.');
  }
  const trimmed = pin.trim();
  if (trimmed !== pin || !/^\d+$/.test(trimmed)) {
    throw new Error('PIN must contain only digits.');
  }
  if (expectedLength !== undefined) {
    if (trimmed.length !== expectedLength) {
      throw new Error(`PIN must be ${expectedLength} digits.`);
    }
    return trimmed;
  }
  if (!isPinLength(trimmed.length)) {
    throw new Error('PIN must be 4 or 6 digits.');
  }
  return trimmed;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) {
    out += byte.toString(16).padStart(2, '0');
  }
  return out;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    const codeA = i < a.length ? a.charCodeAt(i) : 0;
    const codeB = i < b.length ? b.charCodeAt(i) : 0;
    diff |= codeA ^ codeB;
  }
  return diff === 0;
}

async function derivePinHash(
  pin: string,
  saltHex: string,
  iterations: number,
  crypto: CryptoHashProvider,
): Promise<string> {
  if (!Number.isSafeInteger(iterations) || iterations < 1) {
    throw new Error('PIN hash iterations must be a positive integer.');
  }
  let digest = await crypto.sha256Hex(`${saltHex}:${pin}`);
  for (let i = 1; i < iterations; i += 1) {
    digest = await crypto.sha256Hex(`${digest}:${saltHex}:${pin}`);
  }
  return digest;
}

/**
 * Creates a salted, iterated hash credential for a validated 4- or 6-digit PIN.
 * The plain-text PIN is never stored in the returned object.
 */
export async function createPinCredential(
  pin: string,
  crypto: CryptoHashProvider,
  options?: { iterations?: number; now?: Date },
): Promise<StoredPinCredential> {
  const validPin = validatePinFormat(pin);
  const iterations = options?.iterations ?? DEFAULT_PIN_HASH_ITERATIONS;
  const saltBytes = await crypto.getRandomBytes(PIN_SALT_BYTES);
  if (saltBytes.length < PIN_SALT_BYTES) {
    throw new Error('Unable to generate cryptographic salt.');
  }
  const saltHex = bytesToHex(saltBytes);
  const hashHex = await derivePinHash(validPin, saltHex, iterations, crypto);

  return {
    version: 1,
    algorithm: 'sha256-iterated',
    pinLength: validPin.length as PinLength,
    saltHex,
    iterations,
    hashHex,
    updatedAt: (options?.now ?? new Date()).toISOString(),
  };
}

/**
 * Verifies a user-entered PIN against a stored salted credential using
 * constant-time comparison.
 */
export async function verifyPinCredential(
  pin: string,
  credential: StoredPinCredential,
  crypto: CryptoHashProvider,
): Promise<boolean> {
  if (typeof pin !== 'string' || pin.length !== credential.pinLength || !/^\d+$/.test(pin)) {
    return false;
  }
  const candidateHash = await derivePinHash(
    pin,
    credential.saltHex,
    credential.iterations,
    crypto,
  );
  return constantTimeEqual(candidateHash, credential.hashHex);
}

/**
 * Safely parses and validates a serialized credential read from secure storage.
 */
export function parseStoredPinCredential(raw: string | null): StoredPinCredential | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as Record<string, unknown>;
    if (
      record.version !== 1 ||
      record.algorithm !== 'sha256-iterated' ||
      !isPinLength(record.pinLength) ||
      typeof record.saltHex !== 'string' ||
      record.saltHex.length < PIN_SALT_BYTES * 2 ||
      typeof record.iterations !== 'number' ||
      !Number.isSafeInteger(record.iterations) ||
      record.iterations < 1 ||
      typeof record.hashHex !== 'string' ||
      record.hashHex.length === 0 ||
      typeof record.updatedAt !== 'string'
    ) {
      return null;
    }
    return {
      version: 1,
      algorithm: 'sha256-iterated',
      pinLength: record.pinLength,
      saltHex: record.saltHex,
      iterations: record.iterations,
      hashHex: record.hashHex,
      updatedAt: record.updatedAt,
    };
  } catch {
    return null;
  }
}
