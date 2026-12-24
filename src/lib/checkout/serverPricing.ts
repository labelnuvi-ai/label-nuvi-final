import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export interface CheckoutItemInput {
  productId: string;
  color?: string;
  size?: string;
  quantity: number;
}

export interface PricedCheckoutItem {
  productId: string;
  productName: string;
  productImage: string;
  color: string;
  size: string;
  unitPrice: number;
  quantity: number;
}

export interface ServerOrderPricing {
  items: PricedCheckoutItem[];
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  amountInPaise: number;
}

export async function calculateServerOrderPricing(
  rawItems: CheckoutItemInput[]
): Promise<ServerOrderPricing> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error("Your shopping bag is empty.");
  }

  const productIds = Array.from(
    new Set(
      rawItems
        .map((item) => item?.productId)
        .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
    )
  );

  if (productIds.length === 0) {
    throw new Error("No valid product IDs provided.");
  }

  const supabaseAdmin = createAdminSupabaseClient();
  const { data: dbProducts, error } = await supabaseAdmin
    .from("products")
    .select("id, name, price, sale_price, image_url, is_sold_out, is_active")
    .in("id", productIds);

  if (error) {
    const cause = (error as any)?.cause;
    console.error("Supabase product catalog fetch error:", {
      message: error.message,
      causeCode: cause?.code,
      causeMessage: cause?.message,
      causeHostname: cause?.hostname,
    });
    throw new Error(`Failed to load product catalog: ${error.message}`);
  }

  const productMap = new Map((dbProducts || []).map((p) => [p.id, p]));
  const pricedItems: PricedCheckoutItem[] = [];
  let subtotal = 0;

  for (const rawItem of rawItems) {
    const qty = Number(rawItem?.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      throw new Error("Invalid item quantity.");
    }

    const product = productMap.get(rawItem.productId);
    if (!product) {
      throw new Error("One or more items in your bag could not be found.");
    }
    if (product.is_active === false) {
      throw new Error(`"${product.name}" is no longer available.`);
    }
    if (product.is_sold_out) {
      throw new Error(`"${product.name}" is currently sold out.`);
    }

    const unitPrice = Number(product.sale_price ?? product.price);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error(`Invalid price configured for "${product.name}".`);
    }

    subtotal += unitPrice * qty;

    pricedItems.push({
      productId: product.id,
      productName: product.name,
      productImage: product.image_url || "/images/product-dress-front.jpg",
      color: (rawItem.color || "Standard").trim() || "Standard",
      size: (rawItem.size || "M").trim() || "M",
      unitPrice,
      quantity: qty,
    });
  }

  subtotal = Math.round(subtotal * 100) / 100;
  const discount = 0;
  const shipping = subtotal >= 5999 || subtotal === 0 ? 0 : 25;
  const tax = Math.round((subtotal - discount) * 0.05 * 100) / 100;
  const total = Math.max(0, Math.round((subtotal - discount + shipping + tax) * 100) / 100);
  const amountInPaise = Math.round(total * 100);

  return {
    items: pricedItems,
    subtotal,
    discount,
    shipping,
    tax,
    total,
    amountInPaise,
  };
}
