import test from "node:test";
import assert from "node:assert/strict";
import { extractMentions, formatMention } from "../src/lib/mentions.ts";

const ALICE = `pq1_${"a".repeat(64)}`;
const BOB = `pq1_${"b".repeat(64)}`;
const LEGACY_HEX = "a".repeat(64);

test("extractMentions finds @pq1_<keyId> mentions and dedupes", () => {
  const text = `hello @${ALICE.toUpperCase()} and @${BOB}, again @${ALICE}`;
  assert.deepEqual(extractMentions(text), [ALICE, BOB]);
});

test("extractMentions ignores invalid, legacy hex, and email-like mentions", () => {
  assert.deepEqual(extractMentions("hello @abc and @not-a-key"), []);
  assert.deepEqual(extractMentions(`legacy @${LEGACY_HEX}`), []);
  assert.deepEqual(extractMentions(`email foo@${ALICE}`), []);
  assert.deepEqual(extractMentions(`@${ALICE}garbage`), []);
});

test("extractMentions handles punctuation around mentions", () => {
  assert.deepEqual(extractMentions(`(@${ALICE}), @${BOB}!`), [ALICE, BOB]);
});

test("formatMention shortens pq1 key IDs", () => {
  const formatted = formatMention(ALICE);
  assert.match(formatted, /^@pq1_aaaaaaaa…aaaaaa$/);
});
