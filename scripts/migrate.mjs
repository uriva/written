import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const onlyVercelProduction = process.argv.includes("--vercel-production");
if (onlyVercelProduction) {
  if (process.env.VERCEL_ENV !== "production") {
    console.log(
      `Skipping migrations (VERCEL_ENV=${process.env.VERCEL_ENV || "unset"}, not production).`
    );
    process.exit(0);
  }
  if (!process.env.DATABASE_URL?.trim()) {
    console.log("Skipping migrations (DATABASE_URL is not set).");
    process.exit(0);
  }
}

const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const sql = postgres(url, {
  max: 1,
  prepare: false,
  ssl: /(^|[/@])(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(url) ? false : "require",
});

try {
  await migrate(drizzle(sql), { migrationsFolder: "drizzle" });
  console.log("Migrations applied.");
} finally {
  await sql.end();
}
