/**
 * Mentions are written as @<keyId> where keyId is a versioned 68-char hybrid
 * post-quantum key fingerprint (`pq1_<64-char hex SHA-256>`).
 *
 * Written has no global usernames, so a deterministic key ID is the only
 * unambiguous compact mention target that fits comfortably inside posts.
 */

export const MENTION_REGEX_SOURCE = "@[pP][qQ]1_[0-9a-fA-F]{64}(?![a-zA-Z0-9_])";

const MENTION_RE = /(^|[^a-zA-Z0-9_])@([pP][qQ]1_[0-9a-fA-F]{64})(?![a-zA-Z0-9_])/g;

/** Extract unique lowercased key IDs mentioned in a piece of text. */
export function extractMentions(content: string): string[] {
  if (!content) return [];

  const mentions: string[] = [];
  const seen = new Set<string>();

  for (const match of content.matchAll(MENTION_RE)) {
    const keyId = match[2]!.toLowerCase();
    if (seen.has(keyId)) continue;
    seen.add(keyId);
    mentions.push(keyId);
  }

  return mentions;
}

/** Short display form for a mention, e.g. @pq1_a1b2c3d4…9f0e1d. */
export function formatMention(keyId: string): string {
  const clean = keyId.trim().toLowerCase();
  if (clean.startsWith("pq1_") && clean.length > 22) {
    const hex = clean.slice(4);
    return `@pq1_${hex.slice(0, 8)}…${hex.slice(-6)}`;
  }
  if (clean.length <= 18) return `@${clean}`;
  return `@${clean.slice(0, 8)}…${clean.slice(-6)}`;
}
