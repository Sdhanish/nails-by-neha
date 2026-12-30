-- ==============================================================================
-- NAILS & LASHES BY NEHA — PHASE 03 MIGRATION 0006
-- dhanish — 30-12-2026: Complete Row Level Security (RLS) policies for all
-- 17 new tables and unified RBAC alignment for existing Phase 2 tables.
-- Uses SECURITY DEFINER helpers (is_super_admin, is_admin, has_permission)
-- to guarantee zero recursive RLS policy evaluation.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ENABLE RLS ON ALL 17 NEW TABLES
-- ------------------------------------------------------------------------------
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_nail_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_time_off ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 2. USER PROFILES & CUSTOMER ADDRESSES
-- ------------------------------------------------------------------------------
CREATE POLICY "Users can view own profile"
  ON public.user_profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin() OR public.has_permission('view_customers'));

CREATE POLICY "Users can update own profile"
  ON public.user_profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid()); -- Role/permissions/is_active protected by trg_guard_user_profile_privileges

CREATE POLICY "Super admins can manage all user profiles"
  ON public.user_profiles FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Customers manage own addresses"
  ON public.customer_addresses FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Staff with customer view can read addresses"
  ON public.customer_addresses FOR SELECT TO authenticated
  USING (public.is_admin() OR public.has_permission('view_customers') OR public.has_permission('manage_orders'));

-- ------------------------------------------------------------------------------
-- 3. COUPONS (Never directly readable by public/anon; server API validates codes)
-- ------------------------------------------------------------------------------
CREATE POLICY "Admins manage coupons"
  ON public.coupons FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 4. ORDERS & ORDER ITEMS (Inserts strictly server-side via service_role)
-- ------------------------------------------------------------------------------
CREATE POLICY "Customers view own orders"
  ON public.orders FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_permission('manage_orders'));

CREATE POLICY "Authorized staff update order fulfillment"
  ON public.orders FOR UPDATE TO authenticated
  USING (public.has_permission('manage_orders'))
  WITH CHECK (public.has_permission('manage_orders'));

CREATE POLICY "Customers view own order items"
  ON public.order_items FOR SELECT TO authenticated
  USING (
    public.has_permission('manage_orders')
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id AND o.user_id = auth.uid()
    )
  );

-- ------------------------------------------------------------------------------
-- 5. CUSTOM NAIL REQUESTS & QUOTATIONS
-- ------------------------------------------------------------------------------
CREATE POLICY "Customers view own custom requests"
  ON public.custom_nail_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_permission('manage_custom_requests'));

CREATE POLICY "Customers submit own custom requests"
  ON public.custom_nail_requests FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status = 'submitted');

CREATE POLICY "Authorized staff manage custom requests"
  ON public.custom_nail_requests FOR UPDATE TO authenticated
  USING (public.has_permission('manage_custom_requests'))
  WITH CHECK (public.has_permission('manage_custom_requests'));

CREATE POLICY "Customers view quotations for own requests"
  ON public.custom_quotations FOR SELECT TO authenticated
  USING (
    public.has_permission('manage_custom_requests')
    OR EXISTS (
      SELECT 1 FROM public.custom_nail_requests r
      WHERE r.id = custom_quotations.request_id AND r.user_id = auth.uid()
    )
  );

CREATE POLICY "Authorized staff manage custom quotations"
  ON public.custom_quotations FOR ALL TO authenticated
  USING (public.has_permission('manage_custom_requests'))
  WITH CHECK (public.has_permission('manage_custom_requests'));

-- ------------------------------------------------------------------------------
-- 6. SERVICES, STAFF & APPOINTMENTS
-- ------------------------------------------------------------------------------
CREATE POLICY "Public view active services"
  ON public.services FOR SELECT TO public
  USING (is_active = TRUE);

CREATE POLICY "Authorized staff manage services"
  ON public.services FOR ALL TO authenticated
  USING (public.has_permission('manage_services'))
  WITH CHECK (public.has_permission('manage_services'));

CREATE POLICY "Public view active staff members"
  ON public.staff_members FOR SELECT TO public
  USING (is_active = TRUE);

CREATE POLICY "Admins manage staff members"
  ON public.staff_members FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Public view working staff schedules"
  ON public.staff_schedules FOR SELECT TO public
  USING (TRUE);

CREATE POLICY "Authorized staff manage schedules"
  ON public.staff_schedules FOR ALL TO authenticated
  USING (public.has_permission('manage_staff_schedules'))
  WITH CHECK (public.has_permission('manage_staff_schedules'));

CREATE POLICY "Public view staff time off for slot availability"
  ON public.staff_time_off FOR SELECT TO public
  USING (TRUE);

CREATE POLICY "Authorized staff manage time off"
  ON public.staff_time_off FOR ALL TO authenticated
  USING (public.has_permission('manage_staff_schedules'))
  WITH CHECK (public.has_permission('manage_staff_schedules'));

CREATE POLICY "Customers view own appointments"
  ON public.appointments FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_permission('manage_appointments'));

CREATE POLICY "Authorized staff update appointments"
  ON public.appointments FOR UPDATE TO authenticated
  USING (public.has_permission('manage_appointments'))
  WITH CHECK (public.has_permission('manage_appointments'));
-- Note: Appointment INSERTs execute strictly via server API -> create_appointment_hold() (service_role)

-- ------------------------------------------------------------------------------
-- 7. PAYMENTS, REFUNDS, WEBHOOK EVENTS, NOTIFICATIONS & AUDIT LOGS
-- ------------------------------------------------------------------------------
CREATE POLICY "Customers view own payments"
  ON public.payments FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin() OR public.has_permission('view_payments'));
-- Note: All writes to payments occur strictly server-side via service_role

CREATE POLICY "Customers view own refunds"
  ON public.refunds FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_permission('view_payments')
    OR EXISTS (
      SELECT 1 FROM public.payments p
      WHERE p.id = refunds.payment_id AND p.user_id = auth.uid()
    )
  );
-- Note: All refund writes execute strictly server-side via Admin-authorized API (service_role)

CREATE POLICY "Super admins view webhook events"
  ON public.webhook_events FOR SELECT TO authenticated
  USING (public.is_super_admin());

CREATE POLICY "Customers view own notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Customers mark own notifications read"
  ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Super admins view audit logs"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.is_admin());

-- ------------------------------------------------------------------------------
-- 8. ALIGN EXISTING PHASE 2 CATALOG/INVENTORY POLICIES WITH MANAGER PERMISSIONS
-- Preserves all existing public read policies; adds permission-scoped manager access
-- ------------------------------------------------------------------------------
CREATE POLICY "Managers with manage_categories can manage categories"
  ON public.categories FOR ALL TO authenticated
  USING (public.has_permission('manage_categories'))
  WITH CHECK (public.has_permission('manage_categories'));

CREATE POLICY "Managers with manage_categories can manage collections"
  ON public.collections FOR ALL TO authenticated
  USING (public.has_permission('manage_categories'))
  WITH CHECK (public.has_permission('manage_categories'));

CREATE POLICY "Managers with manage_products can manage products"
  ON public.products FOR ALL TO authenticated
  USING (public.has_permission('manage_products'))
  WITH CHECK (public.has_permission('manage_products'));

CREATE POLICY "Managers with manage_products can manage product images"
  ON public.product_images FOR ALL TO authenticated
  USING (public.has_permission('manage_products'))
  WITH CHECK (public.has_permission('manage_products'));

CREATE POLICY "Managers with manage_products can manage product variants"
  ON public.product_variants FOR ALL TO authenticated
  USING (public.has_permission('manage_products'))
  WITH CHECK (public.has_permission('manage_products'));

CREATE POLICY "Managers with manage_inventory can manage inventory"
  ON public.inventory FOR ALL TO authenticated
  USING (public.has_permission('manage_inventory'))
  WITH CHECK (public.has_permission('manage_inventory'));

CREATE POLICY "Managers with manage_inventory can view movements"
  ON public.inventory_movements FOR SELECT TO authenticated
  USING (public.has_permission('manage_inventory'));
