/**
 * Client-side AES-256-GCM + PBKDF2 encryption for Quantra personal vaults and backups.
 * Ensures sensitive personal finance, health, and identity records remain private
 * even when stored on Google Drive or exported as portable backup files.
 */

export interface EncryptedVaultEnvelope {
  quantraEncrypted: true;
  version: 1;
  algorithm: 'AES-GCM-PBKDF2-SHA256';
  iterations: number;
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
  createdAt: string;
}

const ITERATIONS = 100_000;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedVaultEnvelope(obj: unknown): obj is EncryptedVaultEnvelope {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    (obj as EncryptedVaultEnvelope).quantraEncrypted === true &&
    typeof (obj as EncryptedVaultEnvelope).ciphertext === 'string'
  );
}

export async function encryptVaultJson(
  plaintextJson: string,
  passphrase: string
): Promise<EncryptedVaultEnvelope> {
  if (!crypto?.subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const encoded = new TextEncoder().encode(plaintextJson);

  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    encoded
  );

  return {
    quantraEncrypted: true,
    version: 1,
    algorithm: 'AES-GCM-PBKDF2-SHA256',
    iterations: ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuffer)),
    createdAt: new Date().toISOString(),
  };
}

export async function decryptVaultJson(
  envelope: EncryptedVaultEnvelope,
  passphrase: string
): Promise<string> {
  if (!crypto?.subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  const salt = fromBase64(envelope.salt);
  const iv = fromBase64(envelope.iv);
  const ciphertext = fromBase64(envelope.ciphertext);
  const key = await deriveKey(passphrase, salt);

  try {
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      key,
      ciphertext.buffer as ArrayBuffer
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    throw new Error('Incorrect passphrase or corrupted encrypted backup.');
  }
}
