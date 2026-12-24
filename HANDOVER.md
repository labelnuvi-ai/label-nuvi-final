# LABEL NUVI (`uni-luxury-fashion`) — Technical Handover & Audit Report

**Audit Date:** 2026-12-15  
**Scope:** Static code inspection, `npm run build`, and `npm run lint`. No database commands, live browser flows, or deployments were executed; runtime/live-DB behaviors that could not be verified statically are marked **not tested**.

---

## 1. Folder Structure & Page-by-Page Status

### Top-Level Structure
- `src/app/` — Next.js 16 App Router pages, layouts, and API routes
- `src/components/` — `common/` (`Header`, `Footer`, `CartDrawer`, `SearchModal`), `home/` (unused legacy home sections), `product/` (`ProductCard`, `QuickViewModal`, `SizeGuideModal`)
- `src/hooks/` — `useProducts.ts`, `useCMS.ts`
- `src/lib/` — `supabase/` (`client.ts`, `server.ts`, `db.ts`), `email/` (`sender.ts`, `templates.ts`), `cloudinary/upload.ts`, `shipping/shippingEngine.ts`, `couponEngine.ts`, `data/mockData.ts`, `utils/motion.ts`
- `src/store/` — Zustand persisted stores (`useCartStore.ts`, `useWishlistStore.ts`, `useCouponStore.ts`, `useQuickViewStore.ts`, `useSearchStore.ts`)
- `src/types/index.ts` — Shared TypeScript interfaces
- `public/images/` — Static product, editorial, and `campaigns/` (`denim-drop-desktop.png`, `denim-drop-mobile.png`)
- `supabase_schema.sql`, `supabase_seed.sql` — SQL reference/seed scripts

### Every Page (`src/app/**`)

| Route | File Path | Status | Evidence & Notes |
| :--- | :--- | :--- | :--- |
| `/` | `src/app/page.tsx` | **Partly working** | Responsive `<picture>` Denim Drop hero (`denim-drop-desktop.png` / `denim-drop-mobile.png`), Latest Drop, Silk Jogger carousel, and secondary product grid work against `useProducts`. However, `useCMS()` is imported/called but unused in JSX; hero image is unclickable (no `/collections/denim` route exists); Silk Jogger carousel uses static `/images/*` assets. |
| `/shop` | `src/app/shop/page.tsx` | **Working** (live DB **not tested**) | Filters `useProducts()` by `categoryId`, `maxPrice`, and sort order (`featured`, `price-asc`, `price-desc`, `rating`). |
| `/product/[slug]` | `src/app/product/[slug]/page.tsx` | **Working** (live DB **not tested**) | Renders gallery, color/size selectors, add-to-cart, wishlist toggle, size guide modal, and JSON-LD `Product` schema. |
| `/categories/[slug]` | `src/app/categories/[slug]/page.tsx` | **Partly working** | Matches `categories` by `slug` from `useProducts()`. If a header link slug (e.g. `couture-dresses`, `tailored-suiting`, `atelier-outerwear` in `src/components/common/Header.tsx`) is missing from Supabase `categories`, it triggers `notFound()`. |
| `/collections/[slug]` | `src/app/collections/[slug]/page.tsx` | **Partly working** | Matches `collections` by `slug` from `useProducts()`. Header links to `/collections/atelier-drop-26`; triggers `notFound()` if missing from DB. |
| `/cart` | `src/app/cart/page.tsx` | **Partly working** | Cart quantity/remove and coupon UI work locally via `useCartStore`. Coupon validation is client-side only with hardcoded/regex-matched codes (see Section 2). |
| `/checkout` | `src/app/checkout/page.tsx` | **Partly working / Fake defaults** | Pre-fills shipping form with hardcoded fake data (`"Victoria Sterling"`, `"victoria.sterling@vogue.com"`, `"740 Park Avenue, Apt 14B"`, `"Mumbai"`). Razorpay & COD flows exist, but amount is client-trusted and Razorpay key has a hardcoded fallback string. |
| `/checkout/success` | `src/app/checkout/success/page.tsx` | **Partly broken** | Queries `orders` with `.select("*")` (no `order_items(*)` join), then checks `orderDetails.order_items` and reads `item.price` instead of `item.unit_price`, so purchased items will not render. |
| `/track-order` | `src/app/track-order/page.tsx` | **Partly working / Fake tracking** | Queries `orders` + `order_items` via `trackOrderLive` (`src/lib/shipping/shippingEngine.ts`), but if `tracking_number` is null it generates a random `SR-XXXXXXXX` number on the fly, and `shiprocketAdapter`/`delhiveryAdapter` are stubs. |
| `/login` | `src/app/(auth)/login/page.tsx` | **Working** (live OAuth/email **not tested**) | Email/password signup & login plus Google OAuth via Supabase Auth. |
| `/account` | `src/app/account/page.tsx` | **Working** (live session **not tested**) | Requires Supabase user, loads `profiles` and `orders` count, links to subpages. |
| `/account/orders` | `src/app/account/orders/page.tsx` | **Working** (live DB **not tested**) | Fetches `fetchOrdersDb(user.id)`, subscribes to Supabase Realtime on `orders`, and polls every 5s. |
| `/account/wishlist` | `src/app/account/wishlist/page.tsx` | **Partly working** | Uses `useWishlistStore` (localStorage + `wishlist_items` sync when logged in), but does not gate on auth; guests see localStorage state. |
| `/account/addresses` | `src/app/account/addresses/page.tsx` | **Fake data / Broken** | Displays hardcoded `LOCAL_ADDRESSES` (`"Victoria Sterling"`, `"740 Park Avenue"`, New York). The `"ADD ADDRESS"` button has no `onClick` handler and no DB persistence. |
| `/account/settings` | `src/app/account/settings/page.tsx` | **Working** (live DB **not tested**) | Loads and updates `profiles` (`full_name`, `phone`) via `fetchProfile` / `updateProfile`. |
| `/admin/dashboard` | `src/app/admin/dashboard/page.tsx` | **Partly working** | Lists all orders, revenue/order/product metrics, status updates (`updateOrderStatusDb`), and cancellations (`cancelOrderDb`). Status update emails hardcode `"client@labelnuvi.com"`. |
| `/admin/products` | `src/app/admin/products/page.tsx` | **Working** (live DB **not tested**) | Full CRUD for products, categories, and collections via `useProducts.ts`, plus Cloudinary image upload (`src/lib/cloudinary/upload.ts`). |
| `/admin/coupons` | `src/app/admin/coupons/page.tsx` | **Fake / Local only** | Reads/writes only to Zustand `localStorage` (`uni-coupons-storage` in `src/store/useCouponStore.ts`), NOT Supabase. |
| `/admin/cms` | `src/app/admin/cms/page.tsx` | **Partly broken** | Writes to `cms_content` table (`src/hooks/useCMS.ts`), which is missing from `supabase_schema.sql`. Even if saved, `src/app/page.tsx` no longer renders `cms.heroTitle` / `cms.heroSubtitle` / `cms.heroCtaText`. |
| `/about` | `src/app/about/page.tsx` | **Working** | Static brand story page. |
| `/privacy`, `/terms`, `/return-policy` | `src/app/privacy/page.tsx`, `src/app/terms/page.tsx`, `src/app/return-policy/page.tsx` | **Working** | Static legal/policy pages (note: `return-policy` references `support@labelnuvi.in` while `layout.tsx` uses `concierge@labelnuvi.com`). |
| `/contact` (linked in Footer) | *Missing* | **Broken (404)** | `src/components/common/Footer.tsx` line 40 links to `/contact`, which does not exist in `src/app/`. |

*Note on `Footer.tsx` newsletter (`src/components/common/Footer.tsx` lines 13–19):* Submitting the newsletter form only sets local `subscribed` state; it does not save to Supabase or send to any email provider.

---

## 2. Full E-Commerce Flow

1. **Signup & Login (`src/app/(auth)/login/page.tsx`, `src/app/auth/callback/route.ts`)**
   - Email/password signup calls `supabase.auth.signUp` with `emailRedirectTo: ${origin}/auth/callback` and upserts `profiles` (`id`, `full_name`, `phone`).
   - Google OAuth calls `supabase.auth.signInWithOAuth({ provider: "google" })`.
   - `/auth/callback` exchanges `code` for a session (`exchangeCodeForSession`), fires `welcomeTemplate` via `sendEmail`, and redirects to `/account`.
   - Sign-in checks `profiles.role === "admin"` to redirect to `/admin/dashboard` or `/account`.

2. **Cart (`src/store/useCartStore.ts`, `src/lib/supabase/db.ts`, `src/components/common/Header.tsx`)**
   - Cart state is stored in Zustand + `localStorage` (`uni-cart-storage`).
   - On mount in `Header.tsx`, if a Supabase user is logged in, `syncCart(user.id)` merges local items with `cart_items` and calls `syncCartDb`.
   - **Schema mismatch bug:** `supabase_schema.sql` defines `cart_items.size_value`, whereas `src/lib/supabase/db.ts` (`fetchCartDb` line 153 and `syncCartDb` line 187) reads/writes `size`, and `fetchCartDb` queries `products.images` / `colors` / `sizes` directly rather than `product_images` / `product_variants`. Live DB cart sync is **not tested**.

3. **Coupons (`src/store/useCouponStore.ts`, `src/lib/couponEngine.ts`)**
   - Coupons are stored in Zustand (`uni-coupons-storage`) with `INITIAL_COUPONS` (including `NUVI99` for 99% off).
   - `getCouponByCode` also dynamically accepts any string matching `NUVI<num>`, `SAVE<num>`, `OFF<num>`, `PROMO<num>`, or `<num>OFF` (`1–99%` off).
   - `src/lib/couponEngine.ts` exists with `validateAndApplyCoupon`, but `useCartStore.ts` does not call it and there is no server-side coupon validation.

4. **Checkout & Payment (`src/app/checkout/page.tsx`, `src/app/api/create-order/route.ts`, `src/app/api/verify-payment/route.ts`)**
   - Checks `products.is_sold_out` in Supabase for items in cart.
   - **Razorpay flow:** Calls `POST /api/create-order` with `{ amount: grandTotal }` (server trusts client-supplied `amount`). Opens Razorpay Checkout modal using `NEXT_PUBLIC_RAZORPAY_KEY_ID` (or hardcoded fallback `"rzp_live_TIx1NIiRSdXUN3"`). On handler callback, calls `POST /api/verify-payment` to verify HMAC-SHA256 (`razorpay_order_id|razorpay_payment_id` with `RAZORPAY_KEY_SECRET`).
   - **COD flow:** Skips Razorpay and calls `placeOrderWithDetails(null, null, "Pending")`.

5. **Order Persistence (`src/lib/supabase/db.ts` — `createOrderDb`)**
   - Inserts into `orders` (`user_id`, `order_number`, `status`, `subtotal`, `discount`, `shipping`, `total`, `payment_method`, `payment_status`, `payment_id`, and `shipping_*` fields). Note: `tax` is calculated in `checkout/page.tsx` and included in `grandTotal`, but `orders` has no `tax` column in `supabase_schema.sql` and `orderRow` drops `tax`.
   - Inserts line items into `order_items` (`order_id`, `product_id`, `product_name`, `product_image`, `color`, `size`, `unit_price`, `quantity`).
   - Clears cart (`clearCart()`) and redirects to `/checkout/success?orderNumber=...`.

6. **Email (`src/lib/email/sender.ts`, `src/lib/email/templates.ts`)**
   - `createOrderDb` triggers 3 emails via `sendEmail`: customer order confirmation, payment success (if `Paid`), and admin new-order alert (`ADMIN_EMAIL` or `"concierge@labelnuvi.com"`).
   - **Critical runtime issue:** `createOrderDb`, `updateOrderStatusDb`, `cancelOrderDb`, and `checkout/page.tsx` (`payment.failed`) all run in the browser (`"use client"`), where `process.env.RESEND_API_KEY` and `process.env.ADMIN_EMAIL` are `undefined`. `sender.ts` falls back to `"re_dummy_key"` and sends from `"onboarding@resend.dev"`, so client-triggered emails cannot authenticate with Resend. Only `/auth/callback/route.ts` runs on the server.
   - `updateOrderStatusDb` and `cancelOrderDb` also hardcode `recipientEmail = "client@labelnuvi.com"` instead of the customer's email (which isn't stored on `orders`).
   - Live email delivery is **not tested**.

---

## 3. Database Tables & RLS Policies

### Schema (`supabase_schema.sql`) vs. Code Usage
| Table | Used In Code | RLS Policies in `supabase_schema.sql` | Notes / Discrepancies |
| :--- | :--- | :--- | :--- |
| `profiles` | `admin/layout.tsx`, `login/page.tsx`, `account/*`, `db.ts` | `SELECT`: `true`; `INSERT`/`UPDATE`: `auth.uid() = id` | Code queries `profiles.role`, which is not defined in `supabase_schema.sql`. |
| `categories` | `useProducts.ts` | `SELECT`: `true`; `ALL`: `true` | Overly permissive write policy (`USING (true)`). |
| `collections` | `useProducts.ts` | `SELECT`: `true`; `ALL`: `true` | Overly permissive write policy (`USING (true)`). |
| `products` | `useProducts.ts`, `db.ts`, `checkout/page.tsx` | `SELECT`: `true`; `ALL`: `true` | Overly permissive write policy (`USING (true)`). `useProducts.ts` avoids writing `images`/`colors`/`sizes`/`details`/`fabric_care` to `products` (uses `product_images` & `product_variants`), whereas `db.ts` (`fetchCartDb`) still reads them from `products`. |
| `product_images` | `useProducts.ts` | *Not in `supabase_schema.sql`* | Live RLS **not tested**. |
| `product_variants` | `useProducts.ts` | *Not in `supabase_schema.sql`* | Live RLS **not tested**. |
| `cms_content` | `useCMS.ts` | *Not in `supabase_schema.sql`* | Live table/RLS **not tested**. |
| `cart_items` | `db.ts` (`fetchCartDb`, `syncCartDb`) | `ALL`: `auth.uid() = user_id` | Column mismatch: `size_value` in SQL vs `size` in `db.ts`. |
| `wishlist_items` | `db.ts` (`fetchWishlist`, `addToWishlistDb`, `removeFromWishlistDb`) | `ALL`: `auth.uid() = user_id` | Proper user-scoped RLS in SQL. |
| `orders` | `db.ts`, `checkout/success/page.tsx`, `shippingEngine.ts`, `account/page.tsx` | `SELECT`: `true`; `INSERT`: `true`; `UPDATE`: `true` | **Critical:** Any anonymous user can read all orders (including customer PII) and update any order status. |
| `order_items` | `db.ts`, `shippingEngine.ts` | `SELECT`: `true`; `INSERT`: `true` | Publicly readable (`USING (true)`). |
| `email_logs` | `sender.ts` | `SELECT`: `true`; `INSERT`: `true` | Publicly readable (`USING (true)`); exposes recipient emails and subjects. |

*Note: Live Supabase RLS policies on the remote instance were **not tested** (database commands were not run).*

---

## 4. Admin Features & Access Control

### Admin Features
- **Dashboard (`src/app/admin/dashboard/page.tsx`):** Revenue/orders/products/profiles KPIs, search & filter orders (by order number, name, email, status, payment status), view order modal, update order status (`Pending` → `Delivered`), cancel order.
- **Product, Category & Collection Manager (`src/app/admin/products/page.tsx`):** Create/edit/delete products (with dynamic gallery URLs, Cloudinary upload, sizes, colors, flags), categories, and collections.
- **Coupon Manager (`src/app/admin/coupons/page.tsx`):** Create/delete/toggle coupons (local Zustand `localStorage` only; not persisted to DB).
- **Homepage CMS (`src/app/admin/cms/page.tsx`):** Edits `cms_content` (`hero_*` and `announcement_bar`). Only `announcement_bar` is currently reflected in `Header.tsx`.

### How Admin Access Is Checked
- **Client-side only (`src/app/admin/layout.tsx`):** A `"use client"` component calls `supabase.auth.getUser()`, queries `profiles.select("role").eq("id", user.id).single()`, and checks `profile?.role === "admin"`. If not, it redirects via `router.push("/login")` or `router.push("/account")`.
- **No server-side middleware or API auth:** There is no `middleware.ts` protecting `/admin/*`, and Supabase RLS policies in `supabase_schema.sql` use `USING (true)` on `products`, `categories`, `collections`, and `orders` (meaning non-admins with the public anon key can mutate catalog/orders directly via Supabase REST API). Furthermore, `profiles` allows `auth.uid() = id` updates without column-level restriction on `role` in `supabase_schema.sql`.

---

## 5. Environment Variable Names

Extracted from `.env*` and `process.env.*` references in `src/`:
- `ADMIN_EMAIL`
- `CLOUDINARY_URL`
- `NEXT_PUBLIC_CLOUDINARY_API_KEY`
- `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`
- `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET`
- `NEXT_PUBLIC_RAZORPAY_KEY_ID`
- `NEXT_PUBLIC_SITE_URL` *(referenced in `src/app/layout.tsx`, `robots.ts`, `sitemap.ts`; not present in `.env.local`)*
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_SUPABASE_URL`
- `RAZORPAY_KEY_SECRET`
- `RESEND_API_KEY`

---

## 6. Build & Lint Results

- **`npm run build`:**
  - Inside offline sandbox: **Failed** because `next/font/google` could not fetch `Cinzel`, `Inter`, `Outfit`, and `Playfair Display` from `fonts.googleapis.com`.
  - With network access (`BypassSandbox: true`): **Passed** (exit code `0`). Turbopack compiled in `2.2s`, TypeScript finished in `2.4s`, `30/30` static/dynamic routes generated.
- **`npm run lint` (`eslint`):**
  - **Failed** (exit code `1`): **160 problems (97 errors, 63 warnings)**.
  - Primary error categories: `@typescript-eslint/no-explicit-any`, `react/no-unescaped-entities` (e.g., `src/app/about/page.tsx`), `prefer-const` (`src/lib/supabase/db.ts`, `src/store/useCartStore.ts`), and unused imports/variables.

---

## 7. Security, Mobile, Speed & SEO Problems

### Security
- **Permissive RLS (`supabase_schema.sql`):** `orders`, `order_items`, `email_logs`, `products`, `categories`, `collections` have `USING (true)` / `WITH CHECK (true)` policies, exposing customer shipping PII and allowing unauthorized writes.
- **Client-only Admin Guard (`src/app/admin/layout.tsx`):** No Next.js `middleware.ts` or server-side role verification; logs auth user ID/email/profile to browser console.
- **Client-Trusted Payment Amount (`src/app/api/create-order/route.ts`):** Server creates Razorpay orders using `body.amount` sent by the browser without verifying item prices, quantities, or coupons against Supabase.
- **Client-Side Coupon Generation (`src/store/useCouponStore.ts`):** `NUVI99` (99% off) and regex matching (`NUVI<1-99>`, `SAVE<1-99>`, etc.) allow any user to apply up to 99% discount.
- **Hardcoded Fallback Live Key (`src/app/checkout/page.tsx` line 184):** Fallback `rzp_live_...` key ID is embedded in source code.
- **Client-Side Secret Access (`src/lib/email/sender.ts`, `src/app/checkout/page.tsx`):** `RESEND_API_KEY` and `ADMIN_EMAIL` are read in client bundles (returning `undefined` in browser).

### Mobile
- **Responsive Hero:** `src/app/page.tsx` switches between `denim-drop-mobile.png` (`max-width: 767px`) and `denim-drop-desktop.png` (`min-width: 768px`). Visual rendering across viewports (`320px`–`430px`) was **not tested** in a live browser here.
- **Header Hydration Mismatch:** `src/components/common/Header.tsx` line 163 renders `({itemCount})` from `localStorage`-backed Zustand directly during SSR, causing React hydration mismatch errors when the cart is non-empty (observed in previous dev logs).
- **Sticky Filter Bar Offset (`src/app/shop/page.tsx` line 51):** Uses fixed `top-[75px]`, which may overlap or leave a gap under the responsive header + announcement bar on small screens (**not tested** visually).

### Speed / Performance
- **Unoptimized Campaign Images:** `public/images/campaigns/denim-drop-desktop.png` (~6.35 MB) and `denim-drop-mobile.png` (~6.45 MB) are raw PNGs served via `<img>` without WebP/AVIF compression or responsive `srcSet` sizes.
- **Duplicate Font Loading:** `src/app/layout.tsx` loads 4 Google Fonts via `next/font/google` while `src/app/globals.css` line 1 `@import`s 3 additional Google Fonts (`Manrope`, `Space Grotesk`, `Syncopate`).
- **Eager Polling & Unfiltered Client Fetches:** `src/app/account/orders/page.tsx` polls `fetchOrdersDb` every 5 seconds on top of Realtime; `useProducts.ts` fetches the entire catalog client-side on mount for every page using it.

### SEO
- **Broken Footer Link:** `src/components/common/Footer.tsx` links to `/contact` (404).
- **Stale Sitemap (`src/app/sitemap.ts`):** Hardcodes only 3 product slugs (including a malformed slug `sculptural-[#1A1A1A]-power-blazer`) instead of querying `products`, `categories`, and `collections` dynamically.
- **Client-Rendered Pages:** `/shop`, `/product/[slug]`, `/categories/[slug]`, and `/collections/[slug]` are `"use client"` pages that render a loading spinner on initial HTML before fetching from Supabase, limiting SSR crawlability and dynamic per-product `<meta>` tags.
- **Inconsistent Brand Contact & Currency:** `SearchModal.tsx` shows `$` instead of `₹`; `SizeGuideModal.tsx` lists `concierge@uni.com`; `return-policy/page.tsx` uses `support@labelnuvi.in` / `www.labelnuvi.in` while `layout.tsx` uses `labelnuvi.com` / `concierge@labelnuvi.com`.

---

## 8. What's Needed to Add a Men's Collection

1. **Database & Taxonomy (`supabase_schema.sql`, `src/types/index.ts`, `src/hooks/useProducts.ts`):**
   - Add a `gender` or `department` column (e.g., `'women' | 'men' | 'unisex'`) to `products` and/or `categories` and `collections`, or create dedicated Men's `categories` (e.g., `mens-shirts`, `mens-trousers`, `mens-outerwear`) and a `mens` collection in Supabase.
   - Extend `ProductSize` in `src/types/index.ts` if numeric/waist/chest sizes (e.g. `28`–`36`, `38`–`44`) are needed alongside `XXS`–`XXL`.
2. **Navigation & Routing (`src/components/common/Header.tsx`, `src/app/shop/page.tsx`):**
   - Add `"Men"` / Men's category links to `collections` in `Header.tsx` (and mobile drawer), and add a Women / Men / All filter tab on `/shop` (`src/app/shop/page.tsx`).
3. **Size Guide (`src/components/product/SizeGuideModal.tsx`):**
   - `SizeGuideModal.tsx` currently only shows women's `Bust / Waist / Hips` measurements. Add a Women / Men tab or pass product department to display `Chest / Waist / Shoulder / Inseam` for men's garments.
4. **Admin Product Form (`src/app/admin/products/page.tsx`):**
   - Expose a department/gender selector (if added to schema) and support men's size options when creating/editing products.
5. **Copy, Metadata & Sitemap (`src/app/layout.tsx`, `src/app/about/page.tsx`, `src/app/sitemap.ts`):**
   - Update SEO metadata/keywords in `layout.tsx` (currently `"Luxury Women's Atelier"`) and brand copy in `about/page.tsx`, and include the new Men's collection/category URLs in `sitemap.ts`.
6. **Campaign Assets:**
   - Add compressed WebP/AVIF campaign imagery for the Men's drop and link it from homepage sections or `/collections/men`.
