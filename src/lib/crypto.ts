import { ed25519 } from "@noble/curves/ed25519.js";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { concatBytes, randomBytes } from "@noble/hashes/utils.js";

/**
 * Written Hybrid Post-Quantum Cryptography (`pq1`: Ed25519 + ML-DSA-65).
 *
 * Versioned wire formats (crypto-agile: future suites add a new version prefix):
 * - Private key: `pq1:sk:<base64url(64B)>`   = ed25519SecretKey (32B) || mlDsa65Seed (32B)      (93 chars)
 * - Public key:  `pq1:pk:<base64url(1984B)>` = ed25519PublicKey (32B) || mlDsa65PublicKey (1952B) (2653 chars)
 * - Signature:   `pq1:sig:<base64url(3373B)>`= ed25519Signature (64B) || mlDsa65Signature (3309B) (4506 chars)
 * - Key ID:      `pq1_<64 lowercase hex>`    = SHA-256("WRITTEN_PQ1_KEY_ID:" || rawPublicKeyBytes) (68 chars)
 *
 * Security property (hybrid AND): verification succeeds ONLY if BOTH the Ed25519
 * signature AND the ML-DSA-65 (FIPS 204) signature verify over the domain-separated
 * payload `UTF-8("WRITTEN_PQ1_SIG:" + message)`.
 */

export const CRYPTO_VERSION = "pq1" as const;
export const CRYPTO_ALGORITHM = "Ed25519+ML-DSA-65" as const;

export const ED25519_PRIVATE_KEY_BYTES = 32;
export const ED25519_PUBLIC_KEY_BYTES = 32;
export const ED25519_SIGNATURE_BYTES = 64;

export const ML_DSA_65_SEED_BYTES = 32;
export const ML_DSA_65_PUBLIC_KEY_BYTES = 1952;
export const ML_DSA_65_SIGNATURE_BYTES = 3309;

export const HYBRID_PRIVATE_KEY_BYTES =
  ED25519_PRIVATE_KEY_BYTES + ML_DSA_65_SEED_BYTES; // 64
export const HYBRID_PUBLIC_KEY_BYTES =
  ED25519_PUBLIC_KEY_BYTES + ML_DSA_65_PUBLIC_KEY_BYTES; // 1984
export const HYBRID_SIGNATURE_BYTES =
  ED25519_SIGNATURE_BYTES + ML_DSA_65_SIGNATURE_BYTES; // 3373

export const PRIVATE_KEY_PREFIX = `${CRYPTO_VERSION}:sk:` as const;
export const PUBLIC_KEY_PREFIX = `${CRYPTO_VERSION}:pk:` as const;
export const SIGNATURE_PREFIX = `${CRYPTO_VERSION}:sig:` as const;
export const KEY_ID_PREFIX = `${CRYPTO_VERSION}_` as const;

export const PRIVATE_KEY_LENGTH =
  PRIVATE_KEY_PREFIX.length + Math.ceil((HYBRID_PRIVATE_KEY_BYTES * 4) / 3); // 93
export const PUBLIC_KEY_LENGTH =
  PUBLIC_KEY_PREFIX.length + Math.ceil((HYBRID_PUBLIC_KEY_BYTES * 4) / 3); // 2653
export const SIGNATURE_LENGTH =
  SIGNATURE_PREFIX.length + Math.ceil((HYBRID_SIGNATURE_BYTES * 4) / 3); // 4506
export const KEY_ID_HEX_LENGTH = 64;
export const KEY_ID_LENGTH = KEY_ID_PREFIX.length + KEY_ID_HEX_LENGTH; // 68

const SIGNING_DOMAIN_PREFIX = "WRITTEN_PQ1_SIG:";
const KEY_ID_DOMAIN_BYTES = new TextEncoder().encode("WRITTEN_PQ1_KEY_ID:");

const KEY_ID_RE = /^pq1_[0-9a-f]{64}$/;

const B64URL_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

const B64URL_LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64URL_ALPHABET.length; i++) {
    table[B64URL_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function hexToBytes(hex: string): Uint8Array {
  const cleanHex = hex.trim().replace(/^0x/, "");
  if (cleanHex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(cleanHex)) {
    throw new Error("Invalid hex string");
  }
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = parseInt(cleanHex.substring(i, i + 2), 16);
  }
  return bytes;
}

/** Strict RFC 4648 §5 unpadded base64url encoder (browser + Node safe). */
export function bytesToBase64Url(bytes: Uint8Array): string {
  let out = "";
  const len = bytes.length;
  let i = 0;

  while (i + 2 < len) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    out +=
      B64URL_ALPHABET[(n >>> 18) & 63]! +
      B64URL_ALPHABET[(n >>> 12) & 63]! +
      B64URL_ALPHABET[(n >>> 6) & 63]! +
      B64URL_ALPHABET[n & 63]!;
    i += 3;
  }

  const rem = len - i;
  if (rem === 1) {
    const n = bytes[i]! << 16;
    out +=
      B64URL_ALPHABET[(n >>> 18) & 63]! + B64URL_ALPHABET[(n >>> 12) & 63]!;
  } else if (rem === 2) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8);
    out +=
      B64URL_ALPHABET[(n >>> 18) & 63]! +
      B64URL_ALPHABET[(n >>> 12) & 63]! +
      B64URL_ALPHABET[(n >>> 6) & 63]!;
  }

  return out;
}

/**
 * Strict RFC 4648 §5 unpadded base64url decoder.
 * Rejects padding `=`, invalid characters, impossible lengths, and non-zero
 * trailing unused bits (prevents encoding malleability).
 */
export function base64UrlToBytes(input: string): Uint8Array {
  if (typeof input !== "string" || input.length === 0) {
    throw new Error("Invalid base64url string");
  }
  const rem = input.length % 4;
  if (rem === 1) {
    throw new Error("Invalid base64url length");
  }

  const byteLen = Math.floor((input.length * 3) / 4);
  const out = new Uint8Array(byteLen);
  let outIdx = 0;
  let i = 0;

  const readVal = (idx: number): number => {
    const code = input.charCodeAt(idx);
    if (code >= 128) throw new Error("Invalid base64url character");
    const val = B64URL_LOOKUP[code]!;
    if (val < 0) throw new Error("Invalid base64url character");
    return val;
  };

  while (i + 3 < input.length) {
    const a = readVal(i);
    const b = readVal(i + 1);
    const c = readVal(i + 2);
    const d = readVal(i + 3);
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    out[outIdx++] = (n >>> 16) & 0xff;
    out[outIdx++] = (n >>> 8) & 0xff;
    out[outIdx++] = n & 0xff;
    i += 4;
  }

  if (rem === 2) {
    const a = readVal(i);
    const b = readVal(i + 1);
    // Last 4 bits of `b` must be zero for canonical encoding.
    if ((b & 0x0f) !== 0) {
      throw new Error("Non-canonical base64url trailing bits");
    }
    out[outIdx++] = ((a << 2) | (b >>> 4)) & 0xff;
  } else if (rem === 3) {
    const a = readVal(i);
    const b = readVal(i + 1);
    const c = readVal(i + 2);
    // Last 2 bits of `c` must be zero for canonical encoding.
    if ((c & 0x03) !== 0) {
      throw new Error("Non-canonical base64url trailing bits");
    }
    out[outIdx++] = ((a << 2) | (b >>> 4)) & 0xff;
    out[outIdx++] = (((b & 0x0f) << 4) | (c >>> 2)) & 0xff;
  }

  return out;
}

function encodeSigningPayload(message: string): Uint8Array {
  return new TextEncoder().encode(`${SIGNING_DOMAIN_PREFIX}${message}`);
}

interface ParsedVersionedBytes {
  version: typeof CRYPTO_VERSION;
  bytes: Uint8Array;
}

function parseVersionedEncoding(
  value: string,
  expectedKind: "sk" | "pk" | "sig"
): ParsedVersionedBytes {
  const clean = value.trim();
  const firstColon = clean.indexOf(":");
  if (firstColon <= 0) {
    throw new Error(`Missing version prefix for ${expectedKind}`);
  }
  const secondColon = clean.indexOf(":", firstColon + 1);
  if (secondColon <= firstColon + 1) {
    throw new Error(`Malformed prefix for ${expectedKind}`);
  }

  const version = clean.slice(0, firstColon);
  const kind = clean.slice(firstColon + 1, secondColon);
  const encoded = clean.slice(secondColon + 1);

  if (kind !== expectedKind) {
    throw new Error(`Expected ${expectedKind} encoding, got '${kind}'`);
  }

  switch (version) {
    case CRYPTO_VERSION: {
      const expectedBytes =
        expectedKind === "sk"
          ? HYBRID_PRIVATE_KEY_BYTES
          : expectedKind === "pk"
            ? HYBRID_PUBLIC_KEY_BYTES
            : HYBRID_SIGNATURE_BYTES;
      const bytes = base64UrlToBytes(encoded);
      if (bytes.length !== expectedBytes) {
        throw new Error(
          `Invalid ${version}:${expectedKind} byte length (expected ${expectedBytes}, got ${bytes.length})`
        );
      }
      return { version, bytes };
    }
    default:
      throw new Error(`Unsupported cryptographic suite version '${version}'`);
  }
}

export interface KeyPair {
  version: typeof CRYPTO_VERSION;
  algorithm: typeof CRYPTO_ALGORITHM;
  privateKey: string; // pq1:sk:<base64url(64B)>
  publicKey: string;  // pq1:pk:<base64url(1984B)>
  keyId: string;      // pq1_<64-char lowercase hex SHA-256 fingerprint>
}

export function getKeyId(publicKey: string): string {
  const { version, bytes } = parseVersionedEncoding(publicKey, "pk");
  switch (version) {
    case CRYPTO_VERSION: {
      const digest = sha256(concatBytes(KEY_ID_DOMAIN_BYTES, bytes));
      return `${KEY_ID_PREFIX}${bytesToHex(digest)}`;
    }
  }
}

export function generateKeyPair(): KeyPair {
  const edSecretKey = randomBytes(ED25519_PRIVATE_KEY_BYTES);
  const mlSeed = randomBytes(ML_DSA_65_SEED_BYTES);

  const edPublicKey = ed25519.getPublicKey(edSecretKey);
  const { publicKey: mlPublicKey } = ml_dsa65.keygen(mlSeed);

  const rawPrivate = concatBytes(edSecretKey, mlSeed);
  const rawPublic = concatBytes(edPublicKey, mlPublicKey);

  const privateKey = `${PRIVATE_KEY_PREFIX}${bytesToBase64Url(rawPrivate)}`;
  const publicKey = `${PUBLIC_KEY_PREFIX}${bytesToBase64Url(rawPublic)}`;
  const keyId = getKeyId(publicKey);

  return {
    version: CRYPTO_VERSION,
    algorithm: CRYPTO_ALGORITHM,
    privateKey,
    publicKey,
    keyId,
  };
}

export function getPublicKeyFromPrivateKey(privateKey: string): string {
  const { version, bytes } = parseVersionedEncoding(privateKey, "sk");
  switch (version) {
    case CRYPTO_VERSION: {
      const edSecretKey = bytes.subarray(0, ED25519_PRIVATE_KEY_BYTES);
      const mlSeed = bytes.subarray(
        ED25519_PRIVATE_KEY_BYTES,
        HYBRID_PRIVATE_KEY_BYTES
      );
      const edPublicKey = ed25519.getPublicKey(edSecretKey);
      const { publicKey: mlPublicKey } = ml_dsa65.keygen(mlSeed);
      const rawPublic = concatBytes(edPublicKey, mlPublicKey);
      return `${PUBLIC_KEY_PREFIX}${bytesToBase64Url(rawPublic)}`;
    }
  }
}

export function createKeyPairFromPrivateKey(privateKey: string): KeyPair {
  const clean = privateKey.trim();
  const publicKey = getPublicKeyFromPrivateKey(clean);
  const keyId = getKeyId(publicKey);
  return {
    version: CRYPTO_VERSION,
    algorithm: CRYPTO_ALGORITHM,
    privateKey: clean,
    publicKey,
    keyId,
  };
}

export function isValidPubkey(pubkey: string): boolean {
  if (!pubkey || typeof pubkey !== "string") return false;
  try {
    parseVersionedEncoding(pubkey, "pk");
    return true;
  } catch {
    return false;
  }
}

export function isValidPrivateKey(privkey: string): boolean {
  if (!privkey || typeof privkey !== "string") return false;
  try {
    parseVersionedEncoding(privkey, "sk");
    return true;
  } catch {
    return false;
  }
}

export function isValidSignature(signature: string): boolean {
  if (!signature || typeof signature !== "string") return false;
  try {
    parseVersionedEncoding(signature, "sig");
    return true;
  } catch {
    return false;
  }
}

export function isValidKeyId(keyId: string): boolean {
  if (!keyId || typeof keyId !== "string") return false;
  return KEY_ID_RE.test(keyId.trim().toLowerCase());
}

/**
 * Accept either a compact `pq1_<64-hex>` key ID or a full `pq1:pk:<base64url>`
 * hybrid public key and return the canonical lowercased `pq1_<64-hex>` key ID.
 */
export function resolveKeyId(input?: string | null): string | null {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (KEY_ID_RE.test(lower)) {
    return lower;
  }

  try {
    return getKeyId(trimmed);
  } catch {
    return null;
  }
}

export function signPayload(message: string, privateKey: string): string {
  const { version, bytes } = parseVersionedEncoding(privateKey, "sk");
  switch (version) {
    case CRYPTO_VERSION: {
      const edSecretKey = bytes.subarray(0, ED25519_PRIVATE_KEY_BYTES);
      const mlSeed = bytes.subarray(
        ED25519_PRIVATE_KEY_BYTES,
        HYBRID_PRIVATE_KEY_BYTES
      );
      const { secretKey: mlSecretKey } = ml_dsa65.keygen(mlSeed);
      const payload = encodeSigningPayload(message);

      const edSig = ed25519.sign(payload, edSecretKey);
      const mlSig = ml_dsa65.sign(payload, mlSecretKey);

      const combined = concatBytes(edSig, mlSig);
      return `${SIGNATURE_PREFIX}${bytesToBase64Url(combined)}`;
    }
  }
}

export function verifyPayload(
  signature: string,
  message: string,
  publicKey: string
): boolean {
  try {
    if (!signature || !publicKey || !message) return false;
    const parsedSig = parseVersionedEncoding(signature, "sig");
    const parsedPub = parseVersionedEncoding(publicKey, "pk");

    if (parsedSig.version !== parsedPub.version) return false;

    switch (parsedPub.version) {
      case CRYPTO_VERSION: {
        const edPub = parsedPub.bytes.subarray(0, ED25519_PUBLIC_KEY_BYTES);
        const mlPub = parsedPub.bytes.subarray(
          ED25519_PUBLIC_KEY_BYTES,
          HYBRID_PUBLIC_KEY_BYTES
        );
        const edSig = parsedSig.bytes.subarray(0, ED25519_SIGNATURE_BYTES);
        const mlSig = parsedSig.bytes.subarray(
          ED25519_SIGNATURE_BYTES,
          HYBRID_SIGNATURE_BYTES
        );

        const payload = encodeSigningPayload(message);
        const edValid = ed25519.verify(edSig, payload, edPub);
        const mlValid = ml_dsa65.verify(mlSig, payload, mlPub);
        return Boolean(edValid && mlValid);
      }
    }
  } catch {
    return false;
  }
}

// Canonical message generators to ensure deterministic signatures
export function buildPostCanonicalMessage(params: {
  content: string;
  createdAt: number;
  replyToId?: string | null;
}): string {
  return `WRITTEN_POST:${params.content.trim()}:${params.createdAt}:${params.replyToId || ""}`;
}

export function buildEditCanonicalMessage(params: {
  postId: string;
  newContent: string;
  updatedAt: number;
}): string {
  return `WRITTEN_EDIT:${params.postId}:${params.newContent.trim()}:${params.updatedAt}`;
}

export function buildProfileCanonicalMessage(params: {
  pubkey: string;
  name: string;
  bio?: string | null;
  avatar?: string | null;
  updatedAt: number;
}): string {
  return `WRITTEN_PROFILE:${params.pubkey.trim()}:${params.name.trim()}:${(params.bio || "").trim()}:${(params.avatar || "").trim()}:${params.updatedAt}`;
}

// Webhook management actions are authenticated with the same hybrid PQ keys.
export function buildWebhookCanonicalMessage(params: {
  action: string;
  target: string;
  timestamp: number;
}): string {
  return `WRITTEN_WEBHOOK:${params.action}:${params.target}:${params.timestamp}`;
}

export function buildVoteCanonicalMessage(params: {
  postId: string;
  value: -1 | 0 | 1;
  updatedAt: number;
}): string {
  return `WRITTEN_VOTE:${params.postId.trim()}:${params.value}:${params.updatedAt}`;
}

export function buildStanceCanonicalMessage(params: {
  postId: string;
  stance: "support" | "object" | "none";
  updatedAt: number;
}): string {
  return `WRITTEN_STANCE:${params.postId.trim()}:${params.stance}:${params.updatedAt}`;
}

// Hashtag extraction
export function extractHashtags(text: string): string[] {
  if (!text) return [];
  // Match #tag where tag starts with letter/number/underscore, allowing unicode
  const matches = text.match(/#[a-zA-Z0-9_\p{L}]+/gu);
  if (!matches) return [];
  const unique = new Set(
    matches.map((t) => t.slice(1).toLowerCase().trim()).filter(Boolean)
  );
  return Array.from(unique);
}

export function formatShortKey(pubkeyOrKeyId?: string | null): string {
  if (!pubkeyOrKeyId) return "anonymous";
  const resolved = resolveKeyId(pubkeyOrKeyId);
  if (resolved) {
    const hex = resolved.slice(KEY_ID_PREFIX.length);
    return `${KEY_ID_PREFIX}${hex.slice(0, 6)}…${hex.slice(-4)}`;
  }
  const clean = pubkeyOrKeyId.trim();
  if (clean.length <= 16) return clean;
  return `${clean.slice(0, 10)}…${clean.slice(-4)}`;
}
