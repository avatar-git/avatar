/**
 * GLB Asset Encryption — Two-layer protection for IP security.
 *
 * Layer 1: XOR obfuscation (fast, prevents casual download)
 * Layer 2: AES-256-GCM (session-bound, prevents extraction)
 *
 * The encrypted GLB never touches disk on the client — it's decrypted
 * in RAM, parsed by Three.js, and the clear data is GC'd after rendering.
 *
 * Server encrypts: xor(aes(glb)) → CDN
 * Client decrypts: aes_decrypt(xor_decrypt(cdn_bytes)) → Three.js parser
 */

// =============================================================================
// XOR Layer (Fast, lightweight obfuscation)
// =============================================================================

/** XOR encrypt/decrypt a buffer with a single-byte key. Same op for both. */
export function xorTransform(data: ArrayBuffer, key: number): ArrayBuffer {
  const input = new Uint8Array(data);
  const output = new Uint8Array(input.length);
  for (let i = 0; i < input.length; i++) {
    output[i] = input[i] ^ key;
  }
  return output.buffer;
}

// =============================================================================
// AES-256-GCM Layer (Cryptographically secure, session-bound)
// =============================================================================

/** Derive a session key from API token + timestamp using HKDF. */
export async function deriveSessionKey(
  apiToken: string,
  timestamp: number,
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(apiToken + ':' + timestamp),
    'HKDF',
    false,
    ['deriveKey'],
  );

  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: encoder.encode('avatar-session-v1'),
      info: encoder.encode('glb-encryption'),
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** AES-GCM encrypt data with a session key. Returns ciphertext + IV. */
export async function aesEncrypt(
  data: ArrayBuffer,
  sessionKey: CryptoKey,
): Promise<{ encrypted: ArrayBuffer; iv: Uint8Array }> {
  const iv = crypto.getRandomValues(new Uint8Array(12)); // 96-bit IV
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    sessionKey,
    data,
  );
  return { encrypted, iv };
}

/** AES-GCM decrypt data with a session key + IV. */
export async function aesDecrypt(
  encrypted: ArrayBuffer,
  iv: Uint8Array,
  sessionKey: CryptoKey,
): Promise<ArrayBuffer> {
  return crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    sessionKey,
    encrypted,
  );
}

// =============================================================================
// Two-Layer Combined Operations (for SDK use)
// =============================================================================

/** Full encryption: AES-GCM first, then XOR obfuscation. */
export async function encryptGLB(
  glbData: ArrayBuffer,
  sessionKey: CryptoKey,
  xorKey: number,
): Promise<{ encrypted: ArrayBuffer; iv: Uint8Array }> {
  const { encrypted: aesData, iv } = await aesEncrypt(glbData, sessionKey);
  const xorData = xorTransform(aesData, xorKey);
  return { encrypted: xorData, iv };
}

/** Full decryption: XOR first, then AES-GCM. */
export async function decryptGLB(
  encryptedData: ArrayBuffer,
  iv: Uint8Array,
  sessionKey: CryptoKey,
  xorKey: number,
): Promise<ArrayBuffer> {
  const aesData = xorTransform(encryptedData, xorKey);
  return aesDecrypt(aesData, iv, sessionKey);
}
