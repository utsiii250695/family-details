import crypto from 'node:crypto';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

type GeminiSealPayload =
  | { mode: 'none' }
  | { mode: 'aes-gcm'; salt: string; iv: string; ciphertext: string; iterations: number }
  | { mode: 'vault-gated'; mask: string; sealed: string };

function buildGeminiSeal(apiKey: string, accessPassword: string): GeminiSealPayload {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return { mode: 'none' };
  }

  const cleanPwd = accessPassword.trim();
  if (cleanPwd) {
    // Encrypt API key with AES-256-GCM derived via PBKDF2 from GEMINI_ACCESS_PASSWORD.
    // Web Crypto expects ciphertext || 16-byte auth tag concatenated.
    const iterations = 100000;
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const derivedKey = crypto.pbkdf2Sync(cleanPwd, salt, iterations, 32, 'sha256');
    const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey, iv);
    const encrypted = Buffer.concat([cipher.update(cleanKey, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const combined = Buffer.concat([encrypted, authTag]);

    return {
      mode: 'aes-gcm',
      salt: salt.toString('base64'),
      iv: iv.toString('base64'),
      ciphertext: combined.toString('base64'),
      iterations,
    };
  }

  // Default: seal key with a build-time random mask so the raw API key string
  // never appears in plaintext in compiled bundles, and gate unsealing in UI
  // behind Family Vault password verification.
  const keyBytes = Buffer.from(cleanKey, 'utf8');
  const maskBytes = crypto.randomBytes(Math.max(32, keyBytes.length));
  const sealedBytes = Buffer.alloc(keyBytes.length);
  for (let i = 0; i < keyBytes.length; i++) {
    sealedBytes[i] = keyBytes[i] ^ maskBytes[i % maskBytes.length];
  }
  return {
    mode: 'vault-gated',
    mask: maskBytes.toString('base64'),
    sealed: sealedBytes.toString('base64'),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawGeminiKey =
    env.GEMINI_API_KEY ||
    env.VITE_GEMINI_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.VITE_GEMINI_API_KEY ||
    '';
  const rawAiPassword =
    env.GEMINI_ACCESS_PASSWORD ||
    env.VITE_GEMINI_ACCESS_PASSWORD ||
    process.env.GEMINI_ACCESS_PASSWORD ||
    process.env.VITE_GEMINI_ACCESS_PASSWORD ||
    '';

  const geminiSeal = buildGeminiSeal(rawGeminiKey, rawAiPassword);

  return {
    plugins: [react(), tailwindcss()],
    base: './',
    define: {
      __GEMINI_VAULT_SEAL__: JSON.stringify(geminiSeal),
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
    },
  };
});
