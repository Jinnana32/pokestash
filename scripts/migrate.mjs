/**
 * Apply supabase/migrations/*.sql to the linked project.
 *
 * Needs one of:
 *   DATABASE_URL=postgresql://postgres:...@db.<ref>.supabase.co:5432/postgres
 *   SUPABASE_DB_PASSWORD=...   (used with NEXT_PUBLIC_SUPABASE_URL project ref)
 *
 * Usage: npm run db:migrate
 */
import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import postgres from "postgres";

function loadEnvLocal() {
  try {
    const raw = readFileSync(".env.local", "utf8");
    for (const line of raw.split("\n")) {
      if (!line || line.startsWith("#") || !line.includes("=")) continue;
      const i = line.indexOf("=");
      const key = line.slice(0, i).trim();
      const value = line.slice(i + 1).trim();
      if (!(key in process.env) || !process.env[key]) process.env[key] = value;
    }
  } catch {
    /* no .env.local */
  }
}

loadEnvLocal();

function connectionUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  const password = process.env.SUPABASE_DB_PASSWORD;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!password || !supabaseUrl) {
    throw new Error(
      "Set DATABASE_URL or SUPABASE_DB_PASSWORD in .env.local (Database settings → Database password).",
    );
  }

  const ref = new URL(supabaseUrl).hostname.split(".")[0];
  // Direct connection (session mode). Escape password for URL.
  const encoded = encodeURIComponent(password);
  return `postgresql://postgres:${encoded}@db.${ref}.supabase.co:5432/postgres`;
}

const url = connectionUrl();
const sql = postgres(url, { max: 1, ssl: "require" });

const dir = join(process.cwd(), "supabase/migrations");
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

console.log(`Applying ${files.length} migration(s)…`);

try {
  for (const file of files) {
    const path = join(dir, file);
    const body = readFileSync(path, "utf8");
    console.log(`→ ${file}`);
    await sql.unsafe(body);
    console.log(`  ok`);
  }
  console.log("Migrations complete.");
} catch (error) {
  console.error("Migration failed:", error.message ?? error);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
