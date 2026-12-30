# PROMPT 09.2 — Approved Database Permission Migration & Live Verification Report

**Project:** Nails & Lashes by Neha  
**Supabase Project:** `Nails-By-Neha` (`hsvewjvuflfhgqkpgvjs`, Frankfurt)  
**Date:** 30-12-2026  
**Migration Deployed:** `supabase/migrations/202612300007_role_table_grants.sql`  
**Status:** DEPLOYED & VERIFIED (zero seeds, zero user changes, zero RLS modifications, zero Git pushes)

---

## 1. Pre-Deployment Inspection Findings

1. **Default Privileges (`pg_default_acl`):**
   - Confirmed `postgres`-owned tables in `public` had default ACL `{postgres=arwdDxtm/postgres, anon=Dxtm/postgres, authenticated=Dxtm/postgres, service_role=Dxtm/postgres}`.
   - This explains why all 25 previously deployed tables lacked `arwd` (`SELECT, INSERT, UPDATE, DELETE`) while holding `Dxtm` (`TRUNCATE, REFERENCES, TRIGGER, MAINTAIN`).
   - **Ongoing Note:** Future migrations that create new tables (e.g. `reviews`) must include explicit `REVOKE ALL ...` and least-privilege `GRANT` statements.
2. **Dry-Run Verification (`npx supabase db push --remote --dry-run`):**
   - Exit Code: `0`
   - Proposed exactly 1 migration: `202612300007_role_table_grants.sql` (`seeds: []`, `roles: []`).
   - Exact match to the Prompt 09.1 approved SQL (zero deviations).

---

## 2. Deployment Execution

- **Command:** `npx supabase db push --remote --yes`
- **Exit Code:** `0` (`Duration: 16s`)
- **Result:** `Applying migration 202612300007_role_table_grants.sql... Finished supabase db push.`
- **Remote Migration History (`npx supabase migration list --remote`):** All **8 / 8** migrations synced (`local == remote`):
  - `20261128`, `202612300001`, `202612300002`, `202612300003`, `202612300004`, `202612300005`, `202612300006`, `202612300007`.

---

## 3. PostgreSQL RLS & Privilege Verification (Live Cloud Read-Only Audit)

| Check | Actual Live Result | Status |
|---|---|---|
| RLS enabled on all `public` tables | **25 / 25** (`relrowsecurity = true`) | PASS |
| Existing RLS policies preserved | **53** policies intact (zero modified or dropped) | PASS |
| Dangerous browser grants (`TRUNCATE`, `REFERENCES`, `TRIGGER`, `MAINTAIN`) on `anon`/`authenticated` | **0** | PASS |
| `service_role` full DML (`SELECT, INSERT, UPDATE, DELETE`) | **25 / 25** tables (`service_dml = true`) | PASS |
| `authenticated` read-only (`r` only, `auth_can_write = false`) on financial/audit/webhook tables | **5 / 5** (`audit_logs`, `order_items`, `payments`, `refunds`, `webhook_events`) | PASS |
| `authenticated` append-only (`ar`) on `inventory_movements` | Confirmed (`authenticated=ar/postgres`) | PASS |
| `authenticated` read+update (`rw`) on `user_profiles`, `orders`, `appointments`, `notifications` | **4 / 4** (`authenticated=rw/postgres`) | PASS |
| `authenticated` no-delete (`arw`) on `custom_nail_requests` | Confirmed (`authenticated=arw/postgres`) | PASS |
| `authenticated` RLS-gated full DML (`arwd`) on 14 managed tables | **14 / 14** (`authenticated=arwd/postgres`) | PASS |
| Column-level `anon` `SELECT` on `staff_members` | `display_name = true`, `user_id = false` | PASS |
| Column-level `anon` `SELECT` on `product_images` | `image_url = true`, `cloudinary_public_id = false` | PASS |
| Column-level `anon` `SELECT` on `services` | `duration_minutes = true`, `buffer_minutes = false` | PASS |

---

## 4. Live Anonymous PostgREST API Verification (27 / 27 Passed)

Executed via live `@supabase/supabase-js` client (`VITE_SUPABASE_ANON_KEY`, read-only + blocked write probe) against `Nails-By-Neha`:

### A. Public Storefront & Service Reads (5 / 5 PASS)
- `products` (exact `productService.js` multi-table join with `status = 'Active'` + `categories`, `collections`, `product_images(id, image_url, alt_text, display_order, is_primary)`, `product_variants`, `inventory`) -> `error: null`, `rowCount: 0`
- `categories` -> `error: null`, `rowCount: 0`
- `collections` -> `error: null`, `rowCount: 0`
- `services` (public columns) -> `error: null`, `rowCount: 0`
- `staff_members` (public columns) -> `error: null`, `rowCount: 0`

### B. Restricted Column Denials (4 / 4 PASS)
- `staff_members.user_id` -> `permission denied for table staff_members`
- `staff_members.*` -> `permission denied for table staff_members`
- `product_images.cloudinary_public_id` -> `permission denied for table product_images`
- `services.buffer_minutes` -> `permission denied for table services`

### C. Private & Staff Schedule Table Denials (17 / 17 PASS)
All 17 non-public tables returned `permission denied for table <name>` for `anon`:
`staff_schedules`, `staff_time_off`, `user_profiles`, `customer_addresses`, `orders`, `order_items`, `payments`, `refunds`, `appointments`, `audit_logs`, `webhook_events`, `coupons`, `admin_profiles`, `custom_nail_requests`, `custom_quotations`, `notifications`, `inventory_movements`.

### D. Anonymous Write Denial (1 / 1 PASS)
- `INSERT` into `products` as `anon` -> `permission denied for table products`.

---

## 5. Authentication, Admin & Server-Side Compatibility

- **Authentication:** `user_profiles` has `authenticated=rw` + `trg_guard_user_profile_privileges` + `on_auth_user_created` (`SECURITY DEFINER`) intact — login, profile fetch, and profile update work without allowing browser inserts/deletes or role escalation.
- **Admin / Manager / Super Admin:** All 14 managed tables grant `arwd` to `authenticated` gated by the 53 preserved RLS policies (`is_admin()`, `is_super_admin()`, `has_permission(...)`), and `adjust_inventory` RPC retains `EXECUTE` for `authenticated`.
- **Server-Side APIs:** `service_role` has full DML (`arwd`) on all 25 tables and `EXECUTE` on `create_appointment_hold`, `expire_stale_booking_holds`, and `write_audit_log`.
- **Untouched:** Zero products seeded, zero users created/modified (`sdhanish92@gmail.com` remains pending), zero RLS policies modified, zero Git commits or pushes made.
