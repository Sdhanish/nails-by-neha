# PROMPT 10 — Admin Product & Inventory Management Report

**Project:** Nails & Lashes by Neha  
**Date:** 30-12-2026  
**Branch:** `main` (uncommitted working tree; no commits, pushes, or deployments made)  
**Baseline Commit:** `6e448cacfb37f93e82b3236b260988f6deaa7d03`  
**Supabase Project:** `Nails-By-Neha` (`hsvewjvuflfhgqkpgvjs`)  
**Latest Migration:** `202612300007_role_table_grants.sql` (unchanged; 25/25 RLS tables, 53 RLS policies intact)

---

## 1. Pre-Implementation Audit Findings

Inspected `AdminProductList.jsx`, `AdminProductForm.jsx`, `AdminInventory.jsx`, `ImageGalleryUploader.jsx`, `productService.js`, `inventoryService.js`, `cloudinaryService.js`, `AdminLayout.jsx`, and `AppRoutes.jsx`:

1. **Product Service & Form Gaps:**
   - `updateProduct()` omitted `collection_id`, `occasion`, `is_new`, `application_tips`, `removal_tips`, `whats_included`, and `tags`; empty UUID strings (`""`) were not coerced to `null`.
   - `product_variants` CRUD was completely absent from `createProduct()`, `updateProduct()`, and `AdminProductForm.jsx`.
   - Editing an existing product hydrated `images` as plain URL strings, wiping `cloudinary_public_id`, `alt_text`, and `primaryImageIndex` on save.
   - `createProduct()` inserted initial stock directly into `inventory` and `inventory_movements` without checking errors or using the atomic `adjust_inventory` RPC.
   - Demo helpers (`Auto-fill Sample Atelier Set` and `+ Add Atelier Sample Photo` Unsplash button) were present in production Admin UI.
2. **Inventory Service & UI Gaps:**
   - `getInventoryList()` and `getInventoryMovements()` silently caught Supabase errors and fell back to `localStorage`.
   - `AdminInventory.jsx` did not display `reserved_quantity` or `low_stock_threshold` columns, nor allow editing `low_stock_threshold`.
   - Low-stock calculation checked `stock_quantity` instead of `available_quantity` (`stock_quantity - reserved_quantity`).
3. **Cloudinary Security Audit:**
   - `cloudinaryService.js` uses only unsigned upload env vars (`VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`) with **0** `CLOUDINARY_API_SECRET`, `CLOUDINARY_API_KEY`, or `SERVICE_ROLE` references in `src/`.
   - Added strict client-side MIME allowlist (`image/jpeg`, `image/png`, `image/webp`) and 10 MB size validation (`validateImageFile()`), plus per-image Alt Text editing and HTTPS URL entry.
4. **Route & RBAC Protection (Verified Intact):**
   - `/admin/products`, `/admin/products/new`, `/admin/products/edit/:id` are wrapped in `<ProtectedAdminRoute requiredPermission={MANAGER_PERMISSIONS.MANAGE_PRODUCTS}>`.
   - `/admin/inventory` is wrapped in `<ProtectedAdminRoute requiredPermission={MANAGER_PERMISSIONS.MANAGE_INVENTORY}>`.
   - Database RLS enforces `is_admin() OR has_permission('manage_products')` / `manage_inventory` and `adjust_inventory` RPC enforces `has_permission('manage_inventory')` server-side.

---

## 2. Files Modified

| File | Summary of Changes |
|---|---|
| `src/services/cloudinaryService.js` | Added `validateImageFile()` (JPG/PNG/WebP allowlist, 10 MB limit); preserved secret-free unsigned preset architecture |
| `src/services/productService.js` | Added `allVariants`, `reservedQuantity`, and `lowStockThreshold` to `mapDbProductToStorefront()`; completed `createProduct()` & `updateProduct()` for all schema columns (`collection_id`, `occasion`, `is_new`, `application_tips`, `removal_tips`, `tags`), per-image `alt_text`, full `product_variants` sync (preserving existing variant IDs), UUID `null` coercion, explicit Supabase error checks, and atomic `adjust_inventory` RPC for initial stock |
| `src/services/inventoryService.js` | Removed silent `localStorage` fallback when Supabase is configured (throws real errors); computed `isLowStock` / `isOutOfStock` from `availableQuantity`; added `updateLowStockThreshold()` (never modifies `stock_quantity` directly) |
| `src/components/admin/ImageGalleryUploader.jsx` | Removed sample Unsplash button; added `validateImageFile()` checks, Cloudinary config warning banner when `.env` preset is unset, HTTPS URL input, and per-image `Alt Text` inputs while preserving preview, primary star selection, reordering, and removal |
| `src/pages/admin/AdminProductList.jsx` | Added Collection and Stock Level filters (`In Stock`, `Low Stock`, `Out of Stock`), one-click Publish (`Active`) / Unpublish (`Draft`) toggle, `NEW` badge, error banner with Retry, and clean icon placeholder instead of hardcoded Unsplash fallback |
| `src/pages/admin/AdminProductForm.jsx` | Removed demo auto-fill button; added Collection, Occasion, New Arrival flag, Application & Removal Instructions, aligned Shape/Finish options with storefront, added full Product Variants manager (name, size, SKU, shape/length/price override, active toggle), fixed edit hydration for images/alt text/primary index/variants, and strengthened form validation |
| `src/pages/admin/AdminInventory.jsx` | Added `Reserved` and `Alert At` (`low_stock_threshold`) table columns, threshold editing inside the modal (supports threshold-only updates without touching `stock_quantity`), explicit error banner with Retry, and accurate KPI wording |

---

## 3. Database & Security Verification

- **Database Migrations:** None created or modified (existing 8 migrations, 25/25 RLS tables, and 53 RLS policies preserved intact).
- **Frontend Secret Scan:** `0` occurrences of `CLOUDINARY_API_SECRET`, `CLOUDINARY_API_KEY`, or `SERVICE_ROLE` in `src/`.
- **Live Supabase Cloud Anonymous Write & RPC Denials (6 / 6 PASS):**
  - `INSERT public.products` -> `permission denied for table products`
  - `INSERT public.product_images` -> `permission denied for table product_images`
  - `INSERT public.product_variants` -> `permission denied for table product_variants`
  - `UPDATE public.inventory` -> `permission denied for table inventory`
  - `INSERT public.inventory_movements` -> `permission denied for table inventory_movements`
  - `RPC public.adjust_inventory` -> `permission denied for function adjust_inventory`
- **Inventory Calculation Logic Checks (4 / 4 PASS):**
  - Healthy (`stock: 20, reserved: 2, threshold: 5`) -> `available: 18`, `isLowStock: false`, `isOutOfStock: false`
  - Low due to reserved (`stock: 8, reserved: 4, threshold: 5`) -> `available: 4`, `isLowStock: true`, `isOutOfStock: false`
  - Out due to reserved (`stock: 5, reserved: 5, threshold: 5`) -> `available: 0`, `isLowStock: false`, `isOutOfStock: true`
  - Zero stock (`stock: 0, reserved: 0, threshold: 5`) -> `available: 0`, `isLowStock: false`, `isOutOfStock: true`

---

## 4. Lint & Production Build Results

- **ESLint (`npm run lint` / `oxlint`):** Exit code `0` — `0` errors.
- **Production Build (`npm run build` / `vite build`):** Exit code `0` — built cleanly in `2.75s`:
  - `dist/assets/AdminProductList-x94m9Zsh.js`: `16.71 kB` (`4.54 kB` gzip)
  - `dist/assets/AdminInventory-COkR5nM_.js`: `23.18 kB` (`5.23 kB` gzip)
  - `dist/assets/AdminProductForm-BMvp62d0.js`: `36.03 kB` (`8.57 kB` gzip)
  - `dist/assets/index-Bdoty6CB.js`: `480.55 kB` (`145.90 kB` gzip)

---

## 5. Tests Not Executed (Transparent Disclosure)

- **Live Authenticated Admin/Super Admin CRUD Walkthrough in Browser:** Not executed because:
  1. Per strict rules, no user accounts were created/modified (`sdhanish92@gmail.com` provisioning remains pending explicit owner approval) and no fake products/sample data were inserted into Supabase Cloud.
  2. Chrome DevTools (`DevToolsActivePort`) is not active in this environment.
- **Recommended Manual Verification Once Owner Account Is Provisioned:**
  1. Sign in as Super Admin / Admin -> open `/admin/products/new` -> create a real draft product with 2+ images, alt text, and 2 variants -> verify persistence in `/admin/products`.
  2. Publish (`Draft` -> `Active`) -> confirm immediate visibility on `/shop` and `/product/:slug`.
  3. Open `/admin/inventory` -> adjust stock (`+5` / `-2`) with reason and update low-stock threshold -> verify movement appears in Movement Log and negative stock is blocked.
  4. Configure `VITE_CLOUDINARY_CLOUD_NAME` and an unsigned, folder-restricted `VITE_CLOUDINARY_UPLOAD_PRESET` in `.env` before uploading production product photographs.
