import { gcm } from "@noble/ciphers/aes.js";
import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";
import * as Crypto from "expo-crypto";
import { Platform, TurboModuleRegistry } from "react-native";

const ITERATIONS = 100_000;
const KEY_LENGTH_BYTES = 32; // 256 bits
const IV_LENGTH_BYTES = 12; // 96-bit GCM nonce
const SALT_LENGTH_BYTES = 16;

const BASE64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function bytesToBase64(bytes: Uint8Array): string {
  let result = "";
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < len ? bytes[i + 1] : 0;
    const b2 = i + 2 < len ? bytes[i + 2] : 0;

    result += BASE64_CHARS[b0 >> 2];
    result += BASE64_CHARS[((b0 & 0x03) << 4) | (b1 >> 4)];
    result += i + 1 < len ? BASE64_CHARS[((b1 & 0x0f) << 2) | (b2 >> 6)] : "=";
    result += i + 2 < len ? BASE64_CHARS[b2 & 0x3f] : "=";
  }
  return result;
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[\r\n\s]/g, "");
  if (clean.length % 4 !== 0) {
    throw new Error("Invalid base64 string");
  }

  let padding = 0;
  if (clean.endsWith("==")) padding = 2;
  else if (clean.endsWith("=")) padding = 1;

  const outLen = (clean.length / 4) * 3 - padding;
  const bytes = new Uint8Array(outLen);

  let outIdx = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_CHARS.indexOf(clean[i]);
    const c1 = BASE64_CHARS.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === "=" ? 0 : BASE64_CHARS.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === "=" ? 0 : BASE64_CHARS.indexOf(clean[i + 3]);

    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) {
      throw new Error("Invalid base64 character");
    }

    const n = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outIdx < outLen) bytes[outIdx++] = (n >> 16) & 0xff;
    if (outIdx < outLen) bytes[outIdx++] = (n >> 8) & 0xff;
    if (outIdx < outLen) bytes[outIdx++] = n & 0xff;
  }

  return bytes;
}

function encodeUtf8(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

/**
 * Generates a 16-byte random salt encoded as Base64, matching web cryptography.ts.
 */
export function generateSecureSalt(): string {
  const saltBytes = Crypto.getRandomValues(new Uint8Array(SALT_LENGTH_BYTES));
  return bytesToBase64(saltBytes);
}

/**
 * Derives a 256-bit AES-GCM key from a 6-digit PIN and salt.
 * Note: Matches web cryptography.ts which UTF-8 encodes the Base64 salt string.
 */
export async function deriveKeyFromPin(pin: string, salt: string): Promise<Uint8Array> {
  const pinBytes = encodeUtf8(pin);
  const saltBytes = encodeUtf8(salt);

  if (Platform.OS !== "web" && TurboModuleRegistry.get("QuickBase64") != null) {
    try {
      // Only require when QuickBase64 native module is present in the binary
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const QuickCrypto = require("react-native-quick-crypto").default as {
        pbkdf2?: (
          password: Uint8Array,
          salt: Uint8Array,
          iterations: number,
          keylen: number,
          digest: string,
          cb: (err: Error | null, derivedKey?: Uint8Array) => void
        ) => void;
      };
      if (typeof QuickCrypto?.pbkdf2 === "function") {
        return await new Promise<Uint8Array>((resolve, reject) => {
          QuickCrypto.pbkdf2!(
            pinBytes,
            saltBytes,
            ITERATIONS,
            KEY_LENGTH_BYTES,
            "sha256",
            (err, derivedKey) => {
              if (err || !derivedKey) {
                reject(err ?? new Error("PBKDF2 failed"));
                return;
              }
              resolve(new Uint8Array(derivedKey));
            }
          );
        });
      }
    } catch {
      // Fall back to pure-JS PBKDF2 if native module is unavailable
    }
  }

  return pbkdf2Async(sha256, pinBytes, saltBytes, {
    c: ITERATIONS,
    dkLen: KEY_LENGTH_BYTES,
  });
}

/**
 * Encrypts plaintext into Base64(12-byte IV || AES-GCM ciphertext+tag).
 */
export function encryptData(
  text: string,
  key: Uint8Array,
  randomBytesFn: (len: number) => Uint8Array = (len) => Crypto.getRandomValues(new Uint8Array(len))
): string {
  const iv = randomBytesFn(IV_LENGTH_BYTES);
  const plaintext = encodeUtf8(text);
  const ciphertext = gcm(key, iv).encrypt(plaintext);

  const combined = new Uint8Array(iv.length + ciphertext.length);
  combined.set(iv, 0);
  combined.set(ciphertext, iv.length);
  return bytesToBase64(combined);
}

/**
 * Decrypts Base64(12-byte IV || AES-GCM ciphertext+tag) into plaintext.
 */
export function decryptData(combinedBase64: string, key: Uint8Array): string {
  if (!combinedBase64) return "";
  try {
    const combined = base64ToBytes(combinedBase64);
    if (combined.length <= IV_LENGTH_BYTES) {
      throw new Error("Ciphertext too short");
    }
    const iv = combined.subarray(0, IV_LENGTH_BYTES);
    const ciphertext = combined.subarray(IV_LENGTH_BYTES);
    const plaintext = gcm(key, iv).decrypt(ciphertext);
    return decodeUtf8(plaintext);
  } catch {
    throw new Error("Invalid key or corrupted data");
  }
}

export const VaultCrypto = {
  encryptString(value: string, key: Uint8Array): string {
    return encryptData(value, key);
  },
  encryptNumber(value: number, key: Uint8Array): string {
    return encryptData(String(value), key);
  },
  decryptString(encrypted: string, key: Uint8Array): string {
    return decryptData(encrypted, key);
  },
  decryptNumber(encrypted: string, key: Uint8Array): number {
    return Number(decryptData(encrypted, key));
  },
};
