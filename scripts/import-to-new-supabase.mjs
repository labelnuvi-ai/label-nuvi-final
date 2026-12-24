import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const ROOT = process.cwd();
const ENV_PATH = path.join(ROOT, ".env.local");
const BACKUP_DIR = path.join(ROOT, "backup");
const FORBIDDEN_PROJECT_REF = "skkhbtflurynwanbbcfq";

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

function readBackupJson(tableName) {
  const filePath = path.join(BACKUP_DIR, `${tableName}.json`);
  if (!fs.existsSync(filePath)) {
    return [];
  }
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  return Array.isArray(parsed) ? parsed : [];
}

async function upsertRows(supabase, tableName, rows) {
  if (rows.length === 0) {
    return 0;
  }

  const chunkSize = 200;
  let imported = 0;

  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await supabase
      .from(tableName)
      .upsert(chunk, { onConflict: "id" });

    if (error) {
      throw new Error(`Failed upserting into "${tableName}": ${error.message}`);
    }
    imported += chunk.length;
  }

  return imported;
}

async function main() {
  const env = parseEnvFile(ENV_PATH);
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is missing in .env.local");
  }

  if (url.toLowerCase().includes(FORBIDDEN_PROJECT_REF)) {
    throw new Error(
      `SAFETY STOP: NEXT_PUBLIC_SUPABASE_URL contains forbidden old project ref "${FORBIDDEN_PROJECT_REF}". Aborting.`
    );
  }

  if (!serviceRoleKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing in .env.local");
  }

  const supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Load backup files in strict import order
  const categories = readBackupJson("categories");
  const collections = readBackupJson("collections");
  const products = readBackupJson("products");
  const productImages = readBackupJson("product_images");
  const productVariants = readBackupJson("product_variants");

  // 1. categories
  const importedCategories = await upsertRows(supabase, "categories", categories);

  // 2. collections
  const importedCollections = await upsertRows(supabase, "collections", collections);

  // Fetch existing category/collection IDs so foreign keys are verified safely
  const { data: existingCategories, error: catFetchErr } = await supabase
    .from("categories")
    .select("id");
  if (catFetchErr) {
    throw new Error(`Failed reading categories: ${catFetchErr.message}`);
  }
  const validCategoryIds = new Set((existingCategories || []).map((c) => c.id));

  const { data: existingCollections, error: colFetchErr } = await supabase
    .from("collections")
    .select("id");
  if (colFetchErr) {
    throw new Error(`Failed reading collections: ${colFetchErr.message}`);
  }
  const validCollectionIds = new Set((existingCollections || []).map((c) => c.id));

  // 3. products (set missing category_id to null and report)
  const nullifiedCategoryProducts = [];
  const sanitizedProducts = products.map((product) => {
    const next = { ...product };
    if (next.category_id && !validCategoryIds.has(next.category_id)) {
      nullifiedCategoryProducts.push({
        id: next.id,
        name: next.name,
        original_category_id: next.category_id,
      });
      next.category_id = null;
    }
    if (next.collection_id && !validCollectionIds.has(next.collection_id)) {
      next.collection_id = null;
    }
    return next;
  });

  const importedProducts = await upsertRows(supabase, "products", sanitizedProducts);

  // 4. product_images
  const importedImages = await upsertRows(supabase, "product_images", productImages);

  // 5. product_variants
  const importedVariants = await upsertRows(supabase, "product_variants", productVariants);

  console.log("=== Import Summary ===");
  console.log(`categories:       ${importedCategories} / ${categories.length} rows`);
  console.log(`collections:      ${importedCollections} / ${collections.length} rows`);
  console.log(`products:         ${importedProducts} / ${products.length} rows`);
  console.log(`product_images:   ${importedImages} / ${productImages.length} rows`);
  console.log(`product_variants: ${importedVariants} / ${productVariants.length} rows`);

  if (nullifiedCategoryProducts.length > 0) {
    console.log("\nProducts imported with category_id set to null (missing category):");
    for (const item of nullifiedCategoryProducts) {
      console.log(`- ${item.name} (${item.id}) [original category_id: ${item.original_category_id}]`);
    }
  } else {
    console.log("\nNo products had missing non-null category_id references.");
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
