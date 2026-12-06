/**
 * Password-gated in-memory access to the pre-configured Gemini API key from .env.
 *
 * Security guarantees:
 * - The raw API key string is never stored in localStorage or sessionStorage.
 * - The raw API key string is never returned to UI components or rendered in the DOM.
 * - Unlocking requires verifying the password first (either AES-256-GCM decryption
 *   when GEMINI_ACCESS_PASSWORD is set, or Family Vault password verification via
 *   Google Apps Script / active vault session).
 * - Locking the AI or locking the Vault wipes the key from memory immediately.
 */

let unlockedMemoryKey: string | null = null;

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export type GeminiAuthMode = 'none' | 'aes-gcm' | 'vault-gated';

export function getGeminiAuthMode(): GeminiAuthMode {
  if (typeof __GEMINI_VAULT_SEAL__ === 'undefined' || !__GEMINI_VAULT_SEAL__) {
    return 'none';
  }
  return __GEMINI_VAULT_SEAL__.mode;
}

export function hasPreconfiguredGeminiKey(): boolean {
  return getGeminiAuthMode() !== 'none';
}

export function isGeminiSessionUnlocked(): boolean {
  return Boolean(unlockedMemoryKey);
}

export function lockGeminiSession(): void {
  unlockedMemoryKey = null;
}

/**
 * Internal accessor used ONLY by documentExtractor.ts when calling Gemini API.
 * Never pass this into React state or DOM inputs.
 */
export function getUnlockedGeminiKeyInternal(): string {
  return unlockedMemoryKey || '';
}

/**
 * Verifies the user-supplied password and unseals the pre-configured .env Gemini key
 * strictly into module-private memory for the current session.
 */
export async function unlockGeminiWithPassword(
  candidatePassword: string,
  verifyVaultPassword?: (pwd: string) => Promise<boolean>
): Promise<{ ok: boolean; error?: string }> {
  const pwd = candidatePassword;
  if (!pwd) {
    return { ok: false, error: 'Please enter the password to unlock Gemini AI Vision.' };
  }

  const seal = typeof __GEMINI_VAULT_SEAL__ !== 'undefined' ? __GEMINI_VAULT_SEAL__ : { mode: 'none' as const };
  if (seal.mode === 'none') {
    return { ok: false, error: 'No Gemini API key is configured in .env.' };
  }

  if (seal.mode === 'aes-gcm') {
    try {
      const enc = new TextEncoder();
      const keyMaterial = await crypto.subtle.importKey(
        'raw',
        enc.encode(pwd),
        'PBKDF2',
        false,
        ['deriveKey']
      );
      const saltBytes = base64ToUint8Array(seal.salt);
      const ivBytes = base64ToUint8Array(seal.iv);
      const cipherBytes = base64ToUint8Array(seal.ciphertext);

      const aesKey = await crypto.subtle.deriveKey(
        {
          name: 'PBKDF2',
          salt: saltBytes.buffer as ArrayBuffer,
          iterations: seal.iterations,
          hash: 'SHA-256',
        },
        keyMaterial,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
      );

      const decryptedBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: ivBytes.buffer as ArrayBuffer },
        aesKey,
        cipherBytes.buffer as ArrayBuffer
      );
      const keyStr = new TextDecoder().decode(decryptedBuf).trim();
      if (!keyStr) {
        return { ok: false, error: 'Decrypted Gemini API key was empty.' };
      }
      unlockedMemoryKey = keyStr;
      return { ok: true };
    } catch {
      return { ok: false, error: 'Incorrect password. Gemini AI Vision remains locked.' };
    }
  }

  // mode === 'vault-gated': verify against Family Vault password first
  if (!verifyVaultPassword) {
    return { ok: false, error: 'Password verification handler is unavailable.' };
  }
  const valid = await verifyVaultPassword(pwd);
  if (!valid) {
    return { ok: false, error: 'Incorrect password. Gemini AI Vision remains locked.' };
  }

  const maskBytes = base64ToUint8Array(seal.mask);
  const sealedBytes = base64ToUint8Array(seal.sealed);
  const unsealed = new Uint8Array(sealedBytes.length);
  for (let i = 0; i < sealedBytes.length; i++) {
    unsealed[i] = sealedBytes[i] ^ maskBytes[i % maskBytes.length];
  }
  const keyStr = new TextDecoder().decode(unsealed).trim();
  if (!keyStr) {
    return { ok: false, error: 'Configured Gemini API key could not be read.' };
  }
  unlockedMemoryKey = keyStr;
  return { ok: true };
}
