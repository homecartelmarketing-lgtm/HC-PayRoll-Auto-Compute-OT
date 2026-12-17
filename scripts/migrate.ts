import fs from "fs";
import path from "path";
import { Pool } from "pg";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is not set. Set DATABASE_URL in .env to run Postgres migrations.");
    process.exit(1);
  }

  const schemaPath = path.join(process.cwd(), "supabase", "schema.sql");
  const sql = fs.readFileSync(schemaPath, "utf8");

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: process.env.PGSSL === "off" ? false : { rejectUnauthorized: false },
  });

  try {
    await pool.query(sql);
    console.log("Migration applied successfully from supabase/schema.sql");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
