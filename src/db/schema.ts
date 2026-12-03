import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import type { NormalizedWebhookFilters } from "../lib/webhookTypes";

export interface EditHistoryEntry {
  content: string;
  signature: string | null;
  authorKeyId?: string | null;
  authorPubkey: string | null;
  updatedAt: number;
  editSignature: string;
}

export const posts = pgTable(
  "posts",
  {
    id: text("id").primaryKey(),
    content: text("content").notNull(),
    /** Indexed 68-char hybrid PQ key ID (`pq1_<64-hex>`). */
    authorKeyId: text("author_key_id"),
    /** Unindexed full hybrid PQ public key (`pq1:pk:<base64url>`, 2653 chars). */
    authorPubkey: text("author_pubkey"),
    /** Unindexed full hybrid PQ signature (`pq1:sig:<base64url>`, 4506 chars). */
    signature: text("signature"),
    signed: boolean("signed").notNull().default(false),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }),
    replyToId: text("reply_to_id"),
    rootId: text("root_id"),
    tags: text("tags").array().notNull().default([]),
    /** Array of mentioned `pq1_<64-hex>` key IDs. */
    mentions: text("mentions").array().notNull().default([]),
    editHistory: jsonb("edit_history")
      .$type<EditHistoryEntry[]>()
      .notNull()
      .default([]),
  },
  (table) => [
    index("posts_created_at_idx").on(table.createdAt),
    index("posts_author_key_id_idx").on(table.authorKeyId),
    index("posts_reply_to_idx").on(table.replyToId),
    index("posts_root_idx").on(table.rootId),
    index("posts_tags_idx").using("gin", table.tags),
    index("posts_mentions_idx").using("gin", table.mentions),
  ]
);

export const profiles = pgTable(
  "profiles",
  {
    /** Primary key: 68-char hybrid PQ key ID (`pq1_<64-hex>`). */
    keyId: text("key_id").primaryKey(),
    /** Unindexed full hybrid PQ public key (`pq1:pk:<base64url>`). */
    pubkey: text("pubkey").notNull(),
    name: text("name").notNull(),
    bio: text("bio"),
    avatar: text("avatar"),
    signature: text("signature"),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [index("profiles_updated_at_idx").on(table.updatedAt)]
);

export const tags = pgTable(
  "tags",
  {
    name: text("name").primaryKey(),
    postCount: integer("post_count").notNull().default(1),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [index("tags_post_count_idx").on(table.postCount)]
);

export const webhooks = pgTable(
  "webhooks",
  {
    id: text("id").primaryKey(),
    ownerKeyId: text("owner_key_id").notNull(),
    ownerPubkey: text("owner_pubkey").notNull(),
    url: text("url").notNull(),
    secret: text("secret").notNull(),
    description: text("description"),
    filters: jsonb("filters").$type<NormalizedWebhookFilters>().notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    lastDeliveryAt: bigint("last_delivery_at", { mode: "number" }),
    failureCount: integer("failure_count").notNull().default(0),
    disabledReason: text("disabled_reason"),
  },
  (table) => [
    index("webhooks_owner_idx").on(table.ownerKeyId),
    index("webhooks_active_idx").on(table.active),
  ]
);

export const webhookDeliveries = pgTable(
  "webhook_deliveries",
  {
    id: text("id").primaryKey(),
    webhookId: text("webhook_id").notNull(),
    ownerKeyId: text("owner_key_id").notNull(),
    event: text("event").notNull(),
    payload: text("payload").notNull(),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    responseStatus: integer("response_status"),
    error: text("error"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    nextAttemptAt: bigint("next_attempt_at", { mode: "number" }).notNull(),
    deliveredAt: bigint("delivered_at", { mode: "number" }),
  },
  (table) => [
    index("webhook_deliveries_webhook_idx").on(table.webhookId),
    index("webhook_deliveries_status_idx").on(table.status, table.nextAttemptAt),
  ]
);

export const votes = pgTable(
  "votes",
  {
    postId: text("post_id").notNull(),
    voterKeyId: text("voter_key_id").notNull(),
    voterPubkey: text("voter_pubkey").notNull(),
    value: integer("value").notNull(), // +1 ("more of this") or -1 ("less of this")
    signature: text("signature").notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.voterKeyId] }),
    index("votes_post_idx").on(table.postId),
    index("votes_voter_idx").on(table.voterKeyId),
    index("votes_updated_at_idx").on(table.updatedAt),
  ]
);

export const stances = pgTable(
  "stances",
  {
    postId: text("post_id").notNull(),
    voterKeyId: text("voter_key_id").notNull(),
    voterPubkey: text("voter_pubkey").notNull(),
    stance: text("stance").notNull(), // "support" | "object"
    signature: text("signature").notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.voterKeyId] }),
    index("stances_post_idx").on(table.postId),
    index("stances_voter_idx").on(table.voterKeyId),
  ]
);
