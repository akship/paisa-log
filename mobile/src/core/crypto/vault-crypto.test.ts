import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import test from "node:test";
import { gcm } from "@noble/ciphers/aes.js";
import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";

// Test the exact algorithm shared between web (src/lib/cryptography.ts) and mobile (vault-crypto.ts)
const ITERATIONS = 100_000;
const KEY_LENGTH_BITS = 256;
const SALT_STRING = "MDEyMzQ1Njc4OWFiY2RlZg==";
const PIN = "123456";

async function webDeriveKey(pin: string, salt: string) {
  const enc = new TextEncoder();
  const baseKey = await webcrypto.subtle.importKey(
    "raw",
    enc.encode(pin),
    { name: "PBKDF2" },
    false,
    ["deriveBits", "deriveKey"]
  );
  return webcrypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: enc.encode(salt),
      iterations: ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: KEY_LENGTH_BITS },
    true,
    ["encrypt", "decrypt"]
  );
}

async function webEncrypt(text: string, key: webcrypto.CryptoKey): Promise<string> {
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const encrypted = await webcrypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(text)
  );
  const combined = new Uint8Array(iv.length + encrypted.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(encrypted), iv.length);
  return Buffer.from(combined).toString("base64");
}

async function webDecrypt(combinedBase64: string, key: webcrypto.CryptoKey): Promise<string> {
  const combined = Uint8Array.from(Buffer.from(combinedBase64, "base64"));
  const iv = combined.subarray(0, 12);
  const ciphertext = combined.subarray(12);
  const decrypted = await webcrypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext
  );
  return new TextDecoder().decode(decrypted);
}

test("mobile PBKDF2 + AES-GCM is byte-compatible with web WebCrypto", async () => {
  const enc = new TextEncoder();
  const mobileKey = await pbkdf2Async(sha256, enc.encode(PIN), enc.encode(SALT_STRING), {
    c: ITERATIONS,
    dkLen: 32,
  });
  const webKey = await webDeriveKey(PIN, SALT_STRING);

  // 1. Web encrypts -> Mobile decrypts
  const webCipher = await webEncrypt("Coffee at Blue Tokai ₹350", webKey);
  const webBytes = Buffer.from(webCipher, "base64");
  const mobilePlain = new TextDecoder().decode(
    gcm(mobileKey, webBytes.subarray(0, 12)).decrypt(webBytes.subarray(12))
  );
  assert.equal(mobilePlain, "Coffee at Blue Tokai ₹350");

  // 2. Mobile encrypts -> Web decrypts
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const ct = gcm(mobileKey, iv).encrypt(enc.encode("vault-unlocked"));
  const combined = new Uint8Array(iv.length + ct.length);
  combined.set(iv, 0);
  combined.set(ct, iv.length);
  const mobileCipher = Buffer.from(combined).toString("base64");

  const webPlain = await webDecrypt(mobileCipher, webKey);
  assert.equal(webPlain, "vault-unlocked");
});
