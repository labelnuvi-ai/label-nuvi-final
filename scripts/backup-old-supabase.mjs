import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const ROOT = process.cwd();
const ENV_OLD_PATH = path.join(ROOT, ".env.local.old");
const BACKUP_DIR = path.join(ROOT, "backup");
const TABLES = ["categories", "products", "product_images", "product_variants"];

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required file: ${filePath}`);
  }
  const env = {};
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

async function fetchAllRows(supabase, table) {
  const pageSize = 1000;
  let from = 0;
  const allRows = [];

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(`Error reading "${table}": ${error.message}`);
    }

    if (!data || data.length === 0) break;
    allRows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return allRows;
}

async function main() {
  const env = parseEnvFile(ENV_OLD_PATH);
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set in .env.local.old"
    );
  }

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  fs.mkdirSync(BACKUP_DIR, { recursive: true });

  for (const table of TABLES) {
    const rows = await fetchAllRows(supabase, table);
    const outPath = path.join(BACKUP_DIR, `${table}.json`);
    fs.writeFileSync(outPath, JSON.stringify(rows, null, 2), "utf8");
    console.log(`${table}: ${rows.length} rows -> ${path.relative(ROOT, outPath)}`);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
