import test from "node:test";
import assert from "node:assert/strict";
import {
  CRYPTO_ALGORITHM,
  CRYPTO_VERSION,
  ED25519_PUBLIC_KEY_BYTES,
  ED25519_SIGNATURE_BYTES,
  KEY_ID_LENGTH,
  PRIVATE_KEY_LENGTH,
  PUBLIC_KEY_LENGTH,
  PUBLIC_KEY_PREFIX,
  SIGNATURE_LENGTH,
  SIGNATURE_PREFIX,
  base64UrlToBytes,
  buildEditCanonicalMessage,
  buildPostCanonicalMessage,
  buildProfileCanonicalMessage,
  buildWebhookCanonicalMessage,
  bytesToBase64Url,
  createKeyPairFromPrivateKey,
  formatShortKey,
  generateKeyPair,
  getKeyId,
  getPublicKeyFromPrivateKey,
  isValidKeyId,
  isValidPrivateKey,
  isValidPubkey,
  isValidSignature,
  resolveKeyId,
  signPayload,
  verifyPayload,
} from "../src/lib/crypto.ts";
import { pubkeyToFriendlyName } from "../src/lib/nameGenerator.ts";

test("generateKeyPair produces versioned pq1 hybrid Ed25519 + ML-DSA-65 keys", () => {
  const kp = generateKeyPair();

  assert.equal(kp.version, CRYPTO_VERSION);
  assert.equal(kp.algorithm, CRYPTO_ALGORITHM);
  assert.equal(kp.privateKey.length, PRIVATE_KEY_LENGTH);
  assert.equal(kp.publicKey.length, PUBLIC_KEY_LENGTH);
  assert.equal(kp.keyId.length, KEY_ID_LENGTH);

  assert.ok(kp.privateKey.startsWith("pq1:sk:"));
  assert.ok(kp.publicKey.startsWith("pq1:pk:"));
  assert.ok(kp.keyId.startsWith("pq1_"));

  assert.equal(isValidPrivateKey(kp.privateKey), true);
  assert.equal(isValidPubkey(kp.publicKey), true);
  assert.equal(isValidKeyId(kp.keyId), true);
});

test("getPublicKeyFromPrivateKey and createKeyPairFromPrivateKey are deterministic", () => {
  const kp = generateKeyPair();
  const derivedPub = getPublicKeyFromPrivateKey(kp.privateKey);
  assert.equal(derivedPub, kp.publicKey);
  assert.equal(getKeyId(derivedPub), kp.keyId);

  const recreated = createKeyPairFromPrivateKey(kp.privateKey);
  assert.deepEqual(recreated, kp);
});

test("validators reject legacy Ed25519 hex keys, wrong versions, padding, and non-canonical base64url", () => {
  const legacyHex = "a".repeat(64);
  assert.equal(isValidPrivateKey(legacyHex), false);
  assert.equal(isValidPubkey(legacyHex), false);
  assert.equal(isValidKeyId(legacyHex), false);
  assert.equal(resolveKeyId(legacyHex), null);

  const kp = generateKeyPair();
  // Wrong version prefix
  assert.equal(isValidPubkey(kp.publicKey.replace(/^pq1:/, "pq2:")), false);
  assert.equal(isValidPrivateKey(kp.privateKey.replace(/^pq1:/, "pq2:")), false);
  // Wrong kind tag
  assert.equal(isValidPubkey(kp.privateKey), false);
  assert.equal(isValidPrivateKey(kp.publicKey), false);
  // Padding '=' rejected
  assert.equal(isValidPrivateKey(`${kp.privateKey}==`), false);

  // Non-canonical trailing bits in base64url rejected
  // 1 byte (0x00) encodes cleanly as "AA"; "AB" has non-zero low 4 bits
  assert.equal(bytesToBase64Url(new Uint8Array([0])), "AA");
  assert.throws(() => base64UrlToBytes("AB"), /Non-canonical/);
});

test("hybrid signPayload + verifyPayload requires BOTH Ed25519 AND ML-DSA-65 to verify", () => {
  const kp = generateKeyPair();
  const other = generateKeyPair();
  const msg = buildPostCanonicalMessage({
    content: "Post-quantum ready #pqc",
    createdAt: 1765000000000,
    replyToId: null,
  });

  const sig = signPayload(msg, kp.privateKey);
  assert.equal(sig.length, SIGNATURE_LENGTH);
  assert.equal(isValidSignature(sig), true);
  assert.equal(verifyPayload(sig, msg, kp.publicKey), true);

  // Wrong message fails
  assert.equal(verifyPayload(sig, `${msg}!`, kp.publicKey), false);
  // Wrong keypair fails
  assert.equal(verifyPayload(sig, msg, other.publicKey), false);

  // Tampering ONLY with the Ed25519 signature bytes (first 64 bytes) MUST fail
  const sigBytesEdCorrupt = base64UrlToBytes(sig.slice(SIGNATURE_PREFIX.length));
  sigBytesEdCorrupt[0]! ^= 0x01;
  const edCorruptSig = `${SIGNATURE_PREFIX}${bytesToBase64Url(sigBytesEdCorrupt)}`;
  assert.equal(verifyPayload(edCorruptSig, msg, kp.publicKey), false);

  // Tampering ONLY with the ML-DSA-65 signature bytes (bytes 64..3372) MUST fail
  const sigBytesMlCorrupt = base64UrlToBytes(sig.slice(SIGNATURE_PREFIX.length));
  sigBytesMlCorrupt[ED25519_SIGNATURE_BYTES + 10]! ^= 0x01;
  const mlCorruptSig = `${SIGNATURE_PREFIX}${bytesToBase64Url(sigBytesMlCorrupt)}`;
  assert.equal(verifyPayload(mlCorruptSig, msg, kp.publicKey), false);

  // Tampering ONLY with the Ed25519 public key bytes (first 32 bytes) MUST fail
  const pubBytesEdCorrupt = base64UrlToBytes(kp.publicKey.slice(PUBLIC_KEY_PREFIX.length));
  pubBytesEdCorrupt[5]! ^= 0x80;
  const edCorruptPub = `${PUBLIC_KEY_PREFIX}${bytesToBase64Url(pubBytesEdCorrupt)}`;
  assert.equal(verifyPayload(sig, msg, edCorruptPub), false);

  // Tampering ONLY with the ML-DSA-65 public key bytes (bytes 32..1983) MUST fail
  const pubBytesMlCorrupt = base64UrlToBytes(kp.publicKey.slice(PUBLIC_KEY_PREFIX.length));
  pubBytesMlCorrupt[ED25519_PUBLIC_KEY_BYTES + 20]! ^= 0x80;
  const mlCorruptPub = `${PUBLIC_KEY_PREFIX}${bytesToBase64Url(pubBytesMlCorrupt)}`;
  assert.equal(verifyPayload(sig, msg, mlCorruptPub), false);
});

test("canonical messages for edit, profile (case-preserving), and webhook verify cleanly", () => {
  const kp = generateKeyPair();

  const editMsg = buildEditCanonicalMessage({
    postId: "post-1",
    newContent: "Updated content",
    updatedAt: 1765000001000,
  });
  assert.equal(verifyPayload(signPayload(editMsg, kp.privateKey), editMsg, kp.publicKey), true);

  const profileMsg = buildProfileCanonicalMessage({
    pubkey: kp.publicKey,
    name: "Alice",
    bio: "PQ researcher",
    avatar: "",
    updatedAt: 1765000002000,
  });
  // Base64url pubkey case MUST be preserved inside canonical profile message
  assert.ok(profileMsg.includes(kp.publicKey));
  assert.equal(
    verifyPayload(signPayload(profileMsg, kp.privateKey), profileMsg, kp.publicKey),
    true
  );

  const webhookMsg = buildWebhookCanonicalMessage({
    action: "list",
    target: kp.keyId,
    timestamp: 1765000003000,
  });
  assert.equal(
    verifyPayload(signPayload(webhookMsg, kp.privateKey), webhookMsg, kp.publicKey),
    true
  );
});

test("resolveKeyId, formatShortKey, and pubkeyToFriendlyName are consistent across keyId and full publicKey", () => {
  const kp = generateKeyPair();

  assert.equal(resolveKeyId(kp.publicKey), kp.keyId);
  assert.equal(resolveKeyId(kp.keyId), kp.keyId);
  assert.equal(resolveKeyId(kp.keyId.toUpperCase()), kp.keyId);

  assert.equal(formatShortKey(kp.publicKey), formatShortKey(kp.keyId));
  assert.match(formatShortKey(kp.keyId), /^pq1_[0-9a-f]{6}…[0-9a-f]{4}$/);
  assert.equal(formatShortKey(null), "anonymous");

  assert.equal(pubkeyToFriendlyName(kp.publicKey), pubkeyToFriendlyName(kp.keyId));
});
