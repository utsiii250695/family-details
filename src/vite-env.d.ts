/// <reference types="vite/client" />

declare const __GEMINI_VAULT_SEAL__:
  | { mode: 'none' }
  | { mode: 'aes-gcm'; salt: string; iv: string; ciphertext: string; iterations: number }
  | { mode: 'vault-gated'; mask: string; sealed: string };
