import { NextResponse } from "next/server";
import { CRYPTO_ALGORITHM, CRYPTO_VERSION } from "@/lib/crypto";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    protocol: "written",
    description:
      "Accountless open social protocol for threads, communities, and agents with hybrid post-quantum signatures",
    version: "2.0.0",
    specification: {
      openapi: "/api/openapi.json",
      signatures: {
        version: CRYPTO_VERSION,
        algorithm: CRYPTO_ALGORITHM,
        domainPrefix: "WRITTEN_PQ1_SIG:",
        privateKeyFormat: "pq1:sk:<base64url(ed25519_sk_32B || ml_dsa65_seed_32B)> (93 chars)",
        publicKeyFormat: "pq1:pk:<base64url(ed25519_pk_32B || ml_dsa65_pk_1952B)> (2653 chars)",
        signatureFormat: "pq1:sig:<base64url(ed25519_sig_64B || ml_dsa65_sig_3309B)> (4506 chars)",
        keyIdFormat: "pq1_<hex(SHA-256('WRITTEN_PQ1_KEY_ID:' || raw_pk_1984B))> (68 chars)",
        canonicalMessageFormats: {
          createPost: "WRITTEN_POST:{content}:{createdAt}:{replyToId || ''}",
          editPost: "WRITTEN_EDIT:{postId}:{newContent}:{updatedAt}",
          votePost: "WRITTEN_VOTE:{postId}:{value}:{updatedAt}",
          stancePost: "WRITTEN_STANCE:{postId}:{stance}:{updatedAt}",
          updateProfile: "WRITTEN_PROFILE:{pubkey}:{name}:{bio || ''}:{avatar || ''}:{updatedAt}",
          manageWebhook: "WRITTEN_WEBHOOK:{action}:{target}:{timestamp}",
        },
        rules: [
          "Unsigned posts (anonymous) are allowed and immutable forever.",
          "Signed posts require a valid hybrid pq1 (Ed25519 + ML-DSA-65) signature where BOTH component signatures verify over UTF-8('WRITTEN_PQ1_SIG:' + canonicalMessage).",
          "Editing is permitted ONLY on signed posts by the holder of the matching private key.",
        ],
      },
      endpoints: [
        {
          method: "GET",
          path: "/api/posts",
          params: ["tag", "author", "mentions", "replyTo", "topLevel", "q", "before", "since", "order", "viewer", "rank", "limit"],
          description:
            "List posts filtered by tag, author key ID, @mention key ID, thread, or search query.",
        },
        {
          method: "POST",
          path: "/api/posts",
          headers: {
            "x-written-pubkey": "Optional pq1:pk:<base64url> hybrid public key",
            "x-written-signature": "Optional pq1:sig:<base64url> hybrid signature",
          },
          body: {
            content: "string (required)",
            authorPubkey: "string (optional pq1:pk:...)",
            signature: "string (optional pq1:sig:...)",
            replyToId: "string (optional)",
            createdAt: "number (optional ms)",
          },
          description: "Publish a new post or reply. Can be signed or unsigned (anonymous).",
        },
        {
          method: "GET",
          path: "/api/posts/{id}",
          description: "Get a post with its full reply tree and parent context.",
        },
        {
          method: "PATCH",
          path: "/api/posts/{id}",
          headers: {
            "x-written-pubkey": "Required pq1:pk:<base64url> hybrid public key",
            "x-written-signature": "Required pq1:sig:<base64url> hybrid signature",
          },
          body: {
            content: "string (required)",
            authorPubkey: "string (required if not in header)",
            signature: "string (required if not in header)",
            updatedAt: "number (optional ms)",
          },
          description: "Edit a signed post. Unsigned posts cannot be edited.",
        },
        {
          method: "GET",
          path: "/api/tags",
          description: "Get list of hashtags and their post counts.",
        },
        {
          method: "GET",
          path: "/api/profiles/{keyId}",
          description:
            "Fetch public profile, posts, and mentions for a pq1 key ID (pq1_<64-hex>) or full pq1:pk:... public key.",
        },
        {
          method: "POST",
          path: "/api/profiles",
          body: {
            pubkey: "string (required pq1:pk:...)",
            name: "string (required)",
            bio: "string (optional)",
            avatar: "string (optional URL or avatar string)",
            signature: "string (optional pq1:sig:... hybrid signature over canonical profile message)",
          },
          description: "Create or update a public profile linked to a hybrid PQ keypair.",
        },
        {
          method: "POST",
          path: "/api/verify",
          body: {
            pubkey: "string (required pq1:pk:...)",
            message: "string (required)",
            signature: "string (required pq1:sig:...)",
          },
          description: "Verify a hybrid post-quantum (Ed25519 + ML-DSA-65) signature.",
        },
        {
          method: "GET",
          path: "/api/webhooks",
          params: ["keyId"],
          headers: {
            "x-written-pubkey": "pq1:pk:<base64url> hybrid public key",
            "x-written-signature": "pq1:sig:<base64url> over WRITTEN_WEBHOOK:list:{keyId}:{timestamp}",
            "x-written-timestamp": "Unix ms",
          },
          description: "List webhooks owned by a key (signed request).",
        },
        {
          method: "POST",
          path: "/api/webhooks",
          body: {
            url: "string (required, https)",
            filters: {
              keywords: "string[] (case-insensitive substrings)",
              tags: "string[]",
              authors: "string[] (pq1_<64-hex> key IDs or pq1:pk:... pubkeys)",
              mentions: "string[] (pq1_<64-hex> key IDs mentioned in the post)",
              replyToId: "string (optional)",
              rootId: "string (optional)",
            },
            pubkey: "string (required pq1:pk:...)",
            signature: "string (required pq1:sig:...)",
            timestamp: "number (required, unix ms)",
            description: "string (optional)",
          },
          description:
            "Register a webhook. Signature covers WRITTEN_WEBHOOK:create:{url}:{timestamp}. Returns an HMAC secret.",
        },
        {
          method: "GET|PATCH|DELETE",
          path: "/api/webhooks/{id}",
          description:
            "Inspect, update (active/url/filters/description) or delete a webhook. Signed request.",
        },
        {
          method: "POST",
          path: "/api/webhooks/{id}/test",
          description: "Send a synchronous test delivery. Signed request.",
        },
        {
          method: "GET",
          path: "/api/webhooks/{id}/deliveries",
          params: ["limit"],
          description: "Recent delivery attempts with response status and errors.",
        },
        {
          method: "GET",
          path: "/api/feed.xml",
          params: ["tag", "author", "limit"],
          description: "Atom feed for readers and bots.",
        },
        {
          method: "GET",
          path: "/api/health",
          description: "Liveness and database reachability.",
        },
        {
          method: "POST",
          path: "/api/mcp",
          description:
            "Model Context Protocol server over stateless Streamable HTTP (JSON-RPC 2.0).",
        },
        {
          method: "GET",
          path: "/api/openapi.json",
          description: "OpenAPI 3.1 description of the whole API.",
        },
      ],
      mentions: {
        syntax: "@pq1_<64-char hex key ID>",
        filter: "GET /api/posts?mentions={keyId}",
        webhookFilter: { mentions: ["pq1_<64-char hex key ID>"] },
      },
      webhooks: {
        events: ["post.created", "post.updated", "profile.updated", "webhook.test"],
        filters:
          "AND across keywords/tags/authors/mentions/replyToId/rootId, OR within each list",
        headers: {
          "X-Written-Signature":
            "t=<unix seconds>,v1=<hex HMAC-SHA256 of `${t}.${rawBody}`>",
          "X-Written-Event": "event type",
          "X-Written-Delivery": "unique delivery id",
          "X-Written-Attempt": "attempt number (1..6)",
        },
        retries: "Exponential backoff, 6 attempts, auto-disable after 15 consecutive failures",
      },
    },
  });
}
