-- ============================================================================
-- VyaparVision AI — Initial Production Schema for Supabase PostgreSQL
-- Monetary convention: ALL money stored as BIGINT integer paise (INR * 100)
-- Timezone convention: Asia/Kolkata (IST) for business reporting
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Protected schema for administrative grants & privileged helpers
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 1. Core Identity & Multi-Tenant Business Tables
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'te', 'hi')),
  avatar_url TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Kirana & General Store',
  business_type TEXT NOT NULL DEFAULT 'retail' CHECK (business_type IN ('retail', 'wholesale', 'mixed')),
  phone TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  pin_code TEXT,
  gst_number TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'te', 'hi')),
  currency TEXT NOT NULL DEFAULT 'INR',
  logo_url TEXT,
  onboarding_completed BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.business_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'cashier')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, user_id)
);

-- Protected platform administrators table (no self-service insert/update)
CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  granted_by UUID REFERENCES auth.users(id),
  note TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.business_settings (
  business_id UUID PRIMARY KEY REFERENCES public.businesses(id) ON DELETE CASCADE,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  low_stock_alerts BOOLEAN NOT NULL DEFAULT true,
  daily_summary_alerts BOOLEAN NOT NULL DEFAULT true,
  expiry_alert_days INTEGER NOT NULL DEFAULT 30 CHECK (expiry_alert_days >= 1),
  receipt_footer TEXT DEFAULT 'Thank you for shopping with us!',
  allow_below_cost_confirmation BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. Catalog, Suppliers, Customers & Inventory
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, name)
);

CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  address TEXT,
  gst_number TEXT,
  outstanding_paise BIGINT NOT NULL DEFAULT 0 CHECK (outstanding_paise >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, name)
);

CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  credit_balance_paise BIGINT NOT NULL DEFAULT 0 CHECK (credit_balance_paise >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  sku TEXT,
  barcode TEXT,
  unit TEXT NOT NULL DEFAULT 'units',
  purchase_cost_paise BIGINT NOT NULL DEFAULT 0 CHECK (purchase_cost_paise >= 0),
  selling_price_paise BIGINT NOT NULL DEFAULT 0 CHECK (selling_price_paise >= 0),
  current_stock INTEGER NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
  reorder_threshold INTEGER NOT NULL DEFAULT 10 CHECK (reorder_threshold >= 0),
  target_stock INTEGER NOT NULL DEFAULT 30 CHECK (target_stock >= 0),
  expiry_date DATE,
  image_url TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, name)
);

CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('purchase', 'sale', 'return', 'adjustment', 'po_receipt', 'reversal')),
  quantity_delta INTEGER NOT NULL,
  unit_cost_paise BIGINT NOT NULL CHECK (unit_cost_paise >= 0),
  stock_after INTEGER NOT NULL CHECK (stock_after >= 0),
  reference_type TEXT,
  reference_id UUID,
  note TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. Invoices, Sales, Expenses, Payments & Purchase Orders
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  supplier_name TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  invoice_date DATE NOT NULL,
  subtotal_paise BIGINT NOT NULL DEFAULT 0 CHECK (subtotal_paise >= 0),
  discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  tax_paise BIGINT NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
  grand_total_paise BIGINT NOT NULL DEFAULT 0 CHECK (grand_total_paise >= 0),
  storage_path TEXT,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('gemini_scan', 'manual', 'sample_demo')),
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('draft', 'confirmed', 'reversed')),
  idempotency_key TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, supplier_name, invoice_number),
  UNIQUE (business_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS public.invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'units',
  unit_cost_paise BIGINT NOT NULL CHECK (unit_cost_paise >= 0),
  discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  tax_paise BIGINT NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
  line_total_paise BIGINT NOT NULL CHECK (line_total_paise >= 0)
);

CREATE TABLE IF NOT EXISTS public.sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  receipt_number TEXT NOT NULL,
  subtotal_paise BIGINT NOT NULL DEFAULT 0 CHECK (subtotal_paise >= 0),
  discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  total_paise BIGINT NOT NULL DEFAULT 0 CHECK (total_paise >= 0),
  cogs_paise BIGINT NOT NULL DEFAULT 0 CHECK (cogs_paise >= 0),
  gross_profit_paise BIGINT NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'upi', 'card', 'credit')),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'voice', 'text_ai')),
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'reversed')),
  idempotency_key TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS public.sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_paise BIGINT NOT NULL CHECK (unit_price_paise >= 0),
  unit_cost_snapshot_paise BIGINT NOT NULL CHECK (unit_cost_snapshot_paise >= 0),
  line_total_paise BIGINT NOT NULL CHECK (line_total_paise >= 0),
  line_cogs_paise BIGINT NOT NULL CHECK (line_cogs_paise >= 0),
  line_profit_paise BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('rent', 'electricity', 'salary', 'transportation', 'packaging', 'maintenance', 'other')),
  description TEXT NOT NULL,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'upi', 'card', 'bank')),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'reversed')),
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customer_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'upi', 'card', 'bank')),
  note TEXT,
  idempotency_key TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS public.supplier_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  payment_method TEXT NOT NULL DEFAULT 'bank' CHECK (payment_method IN ('cash', 'upi', 'card', 'bank')),
  note TEXT,
  idempotency_key TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  supplier_name TEXT NOT NULL,
  po_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ordered', 'received', 'cancelled')),
  total_estimated_paise BIGINT NOT NULL DEFAULT 0 CHECK (total_estimated_paise >= 0),
  notes TEXT,
  receipt_idempotency_key TEXT,
  received_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, po_number)
);

CREATE TABLE IF NOT EXISTS public.purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'units',
  unit_cost_paise BIGINT NOT NULL CHECK (unit_cost_paise >= 0),
  line_total_paise BIGINT NOT NULL CHECK (line_total_paise >= 0)
);

-- ----------------------------------------------------------------------------
-- 4. Notifications, AI Conversations, Telemetry & Audit Logs
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'success', 'danger')),
  is_read BOOLEAN NOT NULL DEFAULT false,
  action_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New conversation',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  language TEXT DEFAULT 'en',
  structured_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  feature TEXT NOT NULL,
  model TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'error')),
  latency_ms INTEGER,
  total_tokens INTEGER,
  error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT,
  previous_state JSONB,
  next_state JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 5. Indexes for Performance
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_business_members_user ON public.business_members(user_id);
CREATE INDEX IF NOT EXISTS idx_products_business ON public.products(business_id) WHERE is_archived = false;
CREATE INDEX IF NOT EXISTS idx_sales_business_created ON public.sales(business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_business_date ON public.invoices(business_id, invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_business_date ON public.expenses(business_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_movements_product ON public.inventory_movements(product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON public.ai_usage_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. Security Helper Functions
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.is_platform_admin(uid UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.platform_admins
    WHERE user_id = uid AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION private.is_business_member(bid UUID, uid UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.business_members
    WHERE business_id = bid AND user_id = uid AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION private.is_business_owner(bid UUID, uid UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.business_members
    WHERE business_id = bid AND user_id = uid AND role = 'owner' AND is_active = true
  );
$$;

-- Updated_at trigger
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_businesses_updated_at ON public.businesses;
CREATE TRIGGER trg_businesses_updated_at BEFORE UPDATE ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS trg_purchase_orders_updated_at ON public.purchase_orders;
CREATE TRIGGER trg_purchase_orders_updated_at BEFORE UPDATE ON public.purchase_orders
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Auto-create profile row on new Auth user signup
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(NEW.email, '@', 1)),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- ----------------------------------------------------------------------------
-- 7. Atomic Business RPC Functions (Row Locks, Idempotency, Weighted Avg Cost)
-- ----------------------------------------------------------------------------

-- 7a. Create business + owner membership atomically (prevents duplicates)
CREATE OR REPLACE FUNCTION public.create_business_with_owner(
  p_name TEXT,
  p_category TEXT,
  p_business_type TEXT,
  p_phone TEXT DEFAULT NULL,
  p_address TEXT DEFAULT NULL,
  p_city TEXT DEFAULT NULL,
  p_state TEXT DEFAULT NULL,
  p_pin_code TEXT DEFAULT NULL,
  p_gst_number TEXT DEFAULT NULL,
  p_preferred_language TEXT DEFAULT 'en'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing UUID;
  v_bid UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT business_id INTO v_existing
  FROM public.business_members
  WHERE user_id = v_uid AND role = 'owner'
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  INSERT INTO public.businesses (
    owner_id, name, category, business_type, phone, address,
    city, state, pin_code, gst_number, preferred_language, onboarding_completed
  )
  VALUES (
    v_uid, p_name, p_category, p_business_type, p_phone, p_address,
    p_city, p_state, p_pin_code, p_gst_number, p_preferred_language, true
  )
  RETURNING id INTO v_bid;

  INSERT INTO public.business_members (business_id, user_id, role)
  VALUES (v_bid, v_uid, 'owner');

  INSERT INTO public.business_settings (business_id)
  VALUES (v_bid);

  RETURN v_bid;
END;
$$;

-- 7b. Confirm invoice atomically with weighted average cost & idempotency
CREATE OR REPLACE FUNCTION public.confirm_invoice(
  p_business_id UUID,
  p_supplier_name TEXT,
  p_invoice_number TEXT,
  p_invoice_date DATE,
  p_items JSONB,
  p_discount_paise BIGINT,
  p_tax_paise BIGINT,
  p_idempotency_key TEXT,
  p_source TEXT DEFAULT 'manual',
  p_storage_path TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing UUID;
  v_supplier_id UUID;
  v_invoice_id UUID;
  v_subtotal BIGINT := 0;
  v_item JSONB;
  v_prod_id UUID;
  v_cur_stock INT;
  v_cur_cost BIGINT;
  v_qty INT;
  v_unit_cost BIGINT;
  v_line_total BIGINT;
  v_new_stock INT;
  v_new_cost BIGINT;
BEGIN
  IF NOT private.is_business_owner(p_business_id, v_uid) THEN
    RAISE EXCEPTION 'Only the business owner can confirm purchase invoices';
  END IF;

  -- Check idempotency / duplicate invoice
  SELECT id INTO v_existing FROM public.invoices
  WHERE business_id = p_business_id
    AND (idempotency_key = p_idempotency_key OR (supplier_name = p_supplier_name AND invoice_number = p_invoice_number))
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    RAISE EXCEPTION 'Duplicate invoice detected: % from %', p_invoice_number, p_supplier_name;
  END IF;

  -- Upsert supplier
  INSERT INTO public.suppliers (business_id, name)
  VALUES (p_business_id, p_supplier_name)
  ON CONFLICT (business_id, name) DO UPDATE SET updated_at = now()
  RETURNING id INTO v_supplier_id;

  -- Calculate subtotal strictly server-side
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_item ->> 'quantity')::INT;
    v_unit_cost := (v_item ->> 'unit_cost_paise')::BIGINT;
    IF v_qty <= 0 OR v_unit_cost < 0 THEN
      RAISE EXCEPTION 'Invalid invoice line quantity or cost';
    END IF;
    v_subtotal := v_subtotal + (v_qty * v_unit_cost);
  END LOOP;

  INSERT INTO public.invoices (
    business_id, supplier_id, supplier_name, invoice_number, invoice_date,
    subtotal_paise, discount_paise, tax_paise,
    grand_total_paise, storage_path, source, status, idempotency_key, created_by
  ) VALUES (
    p_business_id, v_supplier_id, p_supplier_name, p_invoice_number, p_invoice_date,
    v_subtotal, GREATEST(0, COALESCE(p_discount_paise, 0)), GREATEST(0, COALESCE(p_tax_paise, 0)),
    GREATEST(0, v_subtotal - GREATEST(0, COALESCE(p_discount_paise, 0)) + GREATEST(0, COALESCE(p_tax_paise, 0))),
    p_storage_path, p_source, 'confirmed', p_idempotency_key, v_uid
  ) RETURNING id INTO v_invoice_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_item ->> 'quantity')::INT;
    v_unit_cost := (v_item ->> 'unit_cost_paise')::BIGINT;
    v_line_total := v_qty * v_unit_cost;

    SELECT id, current_stock, purchase_cost_paise
    INTO v_prod_id, v_cur_stock, v_cur_cost
    FROM public.products
    WHERE business_id = p_business_id AND lower(name) = lower(v_item ->> 'product_name')
    FOR UPDATE;

    IF v_prod_id IS NULL THEN
      INSERT INTO public.products (
        business_id, supplier_id, name, unit, purchase_cost_paise,
        selling_price_paise, current_stock, reorder_threshold, target_stock
      ) VALUES (
        p_business_id, v_supplier_id, v_item ->> 'product_name',
        COALESCE(v_item ->> 'unit', 'units'), v_unit_cost,
        ROUND(v_unit_cost * 1.25)::BIGINT, v_qty, 10, 30
      ) RETURNING id, current_stock INTO v_prod_id, v_new_stock;
    ELSE
      v_new_stock := v_cur_stock + v_qty;
      -- Weighted average cost
      v_new_cost := CASE WHEN v_new_stock > 0
        THEN ROUND(((v_cur_stock::NUMERIC * v_cur_cost) + (v_qty::NUMERIC * v_unit_cost)) / v_new_stock)::BIGINT
        ELSE v_unit_cost
      END;
      UPDATE public.products
      SET current_stock = v_new_stock,
          purchase_cost_paise = v_new_cost,
          supplier_id = COALESCE(supplier_id, v_supplier_id)
      WHERE id = v_prod_id;
    END IF;

    INSERT INTO public.invoice_items (
      invoice_id, product_id, product_name, quantity, unit, unit_cost_paise, line_total_paise
    ) VALUES (
      v_invoice_id, v_prod_id, v_item ->> 'product_name', v_qty,
      COALESCE(v_item ->> 'unit', 'units'), v_unit_cost, v_line_total
    );

    INSERT INTO public.inventory_movements (
      business_id, product_id, movement_type, quantity_delta,
      unit_cost_paise, stock_after, reference_type, reference_id, note, created_by
    ) VALUES (
      p_business_id, v_prod_id, 'purchase', v_qty,
      v_unit_cost, v_new_stock, 'invoice', v_invoice_id,
      'Invoice ' || p_invoice_number || ' from ' || p_supplier_name, v_uid
    );
  END LOOP;

  RETURN v_invoice_id;
END;
$$;

-- 7c. Record sale atomically with stock locking & historical cost snapshot
CREATE OR REPLACE FUNCTION public.record_sale(
  p_business_id UUID,
  p_items JSONB,
  p_discount_paise BIGINT,
  p_payment_method TEXT,
  p_idempotency_key TEXT,
  p_customer_id UUID DEFAULT NULL,
  p_source TEXT DEFAULT 'manual',
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing UUID;
  v_sale_id UUID;
  v_subtotal BIGINT := 0;
  v_cogs BIGINT := 0;
  v_total BIGINT := 0;
  v_item JSONB;
  v_prod RECORD;
  v_qty INT;
  v_price BIGINT;
  v_receipt TEXT;
BEGIN
  IF NOT private.is_business_member(p_business_id, v_uid) THEN
    RAISE EXCEPTION 'Unauthorized for this business';
  END IF;

  SELECT id INTO v_existing FROM public.sales
  WHERE business_id = p_business_id AND idempotency_key = p_idempotency_key
  LIMIT 1;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  v_receipt := 'INV-' || to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYMMDD-HH24MISS');

  -- First validate stock & compute totals
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_item ->> 'quantity')::INT;
    v_price := (v_item ->> 'unit_price_paise')::BIGINT;
    IF v_qty <= 0 OR v_price < 0 THEN
      RAISE EXCEPTION 'Invalid sale quantity or unit price';
    END IF;
    SELECT * INTO v_prod FROM public.products
    WHERE id = (v_item ->> 'product_id')::UUID AND business_id = p_business_id
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found in this business';
    END IF;
    IF v_prod.current_stock < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for % (available: %, requested: %)', v_prod.name, v_prod.current_stock, v_qty;
    END IF;
    v_subtotal := v_subtotal + (v_qty * v_price);
    v_cogs := v_cogs + (v_qty * v_prod.purchase_cost_paise);
  END LOOP;

  v_total := GREATEST(0, v_subtotal - GREATEST(0, COALESCE(p_discount_paise, 0)));

  INSERT INTO public.sales (
    business_id, customer_id, receipt_number, subtotal_paise, discount_paise,
    total_paise, cogs_paise, gross_profit_paise, payment_method, source, notes,
    status, idempotency_key, created_by
  ) VALUES (
    p_business_id, p_customer_id, v_receipt, v_subtotal, GREATEST(0, COALESCE(p_discount_paise, 0)),
    v_total, v_cogs, v_total - v_cogs, p_payment_method, p_source, p_notes,
    'confirmed', p_idempotency_key, v_uid
  ) RETURNING id INTO v_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_item ->> 'quantity')::INT;
    v_price := (v_item ->> 'unit_price_paise')::BIGINT;
    SELECT * INTO v_prod FROM public.products WHERE id = (v_item ->> 'product_id')::UUID;

    UPDATE public.products
    SET current_stock = current_stock - v_qty
    WHERE id = v_prod.id;

    INSERT INTO public.sale_items (
      sale_id, product_id, product_name, quantity, unit_price_paise,
      unit_cost_snapshot_paise, line_total_paise, line_cogs_paise, line_profit_paise
    ) VALUES (
      v_sale_id, v_prod.id, v_prod.name, v_qty, v_price,
      v_prod.purchase_cost_paise, v_qty * v_price, v_qty * v_prod.purchase_cost_paise,
      (v_qty * v_price) - (v_qty * v_prod.purchase_cost_paise)
    );

    INSERT INTO public.inventory_movements (
      business_id, product_id, movement_type, quantity_delta,
      unit_cost_paise, stock_after, reference_type, reference_id, note, created_by
    ) VALUES (
      p_business_id, v_prod.id, 'sale', -v_qty,
      v_prod.purchase_cost_paise, v_prod.current_stock - v_qty,
      'sale', v_sale_id, 'Receipt ' || v_receipt, v_uid
    );
  END LOOP;

  IF p_payment_method = 'credit' AND p_customer_id IS NOT NULL THEN
    UPDATE public.customers
    SET credit_balance_paise = credit_balance_paise + v_total
    WHERE id = p_customer_id AND business_id = p_business_id;
  END IF;

  RETURN v_sale_id;
END;
$$;

-- 7d. Receive Purchase Order atomically (idempotent — increases inventory ONLY once)
CREATE OR REPLACE FUNCTION public.receive_purchase_order(
  p_po_id UUID,
  p_idempotency_key TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_po RECORD;
  v_item RECORD;
  v_prod RECORD;
  v_new_stock INT;
  v_new_cost BIGINT;
BEGIN
  SELECT * INTO v_po FROM public.purchase_orders WHERE id = p_po_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase order not found';
  END IF;
  IF NOT private.is_business_owner(v_po.business_id, v_uid) THEN
    RAISE EXCEPTION 'Only the business owner can receive purchase orders';
  END IF;
  IF v_po.status = 'received' THEN
    RETURN false;
  END IF;

  FOR v_item IN SELECT * FROM public.purchase_order_items WHERE purchase_order_id = p_po_id LOOP
    IF v_item.product_id IS NOT NULL THEN
      SELECT * INTO v_prod FROM public.products WHERE id = v_item.product_id FOR UPDATE;
      v_new_stock := v_prod.current_stock + v_item.quantity;
      v_new_cost := CASE WHEN v_new_stock > 0
        THEN ROUND(((v_prod.current_stock::NUMERIC * v_prod.purchase_cost_paise) + (v_item.quantity::NUMERIC * v_item.unit_cost_paise)) / v_new_stock)::BIGINT
        ELSE v_item.unit_cost_paise
      END;
      UPDATE public.products
      SET current_stock = v_new_stock, purchase_cost_paise = v_new_cost
      WHERE id = v_prod.id;

      INSERT INTO public.inventory_movements (
        business_id, product_id, movement_type, quantity_delta,
        unit_cost_paise, stock_after, reference_type, reference_id, note, created_by
      ) VALUES (
        v_po.business_id, v_prod.id, 'po_receipt', v_item.quantity,
        v_item.unit_cost_paise, v_new_stock, 'purchase_order', p_po_id,
        'Received PO ' || v_po.po_number, v_uid
      );
    END IF;
  END LOOP;

  UPDATE public.purchase_orders
  SET status = 'received', receipt_idempotency_key = p_idempotency_key, received_at = now()
  WHERE id = p_po_id;

  RETURN true;
END;
$$;

-- 7e. Settle customer credit balance atomically
CREATE OR REPLACE FUNCTION public.settle_customer_credit(
  p_business_id UUID,
  p_customer_id UUID,
  p_amount_paise BIGINT,
  p_payment_method TEXT,
  p_idempotency_key TEXT,
  p_note TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_cust RECORD;
  v_pid UUID;
BEGIN
  IF NOT private.is_business_owner(p_business_id, v_uid) THEN
    RAISE EXCEPTION 'Only the business owner can settle credit balances';
  END IF;
  SELECT * INTO v_cust FROM public.customers
  WHERE id = p_customer_id AND business_id = p_business_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer not found';
  END IF;
  IF p_amount_paise <= 0 OR p_amount_paise > v_cust.credit_balance_paise THEN
    RAISE EXCEPTION 'Settlement amount must be between 1 paise and outstanding balance';
  END IF;

  INSERT INTO public.customer_payments (
    business_id, customer_id, amount_paise, payment_method, note, idempotency_key, created_by
  ) VALUES (
    p_business_id, p_customer_id, p_amount_paise, p_payment_method, p_note, p_idempotency_key, v_uid
  ) RETURNING id INTO v_pid;

  UPDATE public.customers
  SET credit_balance_paise = credit_balance_paise - p_amount_paise
  WHERE id = p_customer_id;

  RETURN v_pid;
END;
$$;

-- 7f. Reverse a confirmed sale atomically
CREATE OR REPLACE FUNCTION public.reverse_sale(p_sale_id UUID, p_reason TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_sale RECORD;
  v_item RECORD;
  v_new_stock INT;
BEGIN
  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND OR v_sale.status = 'reversed' THEN
    RETURN false;
  END IF;
  IF NOT private.is_business_owner(v_sale.business_id, v_uid) THEN
    RAISE EXCEPTION 'Only the business owner can reverse a confirmed sale';
  END IF;

  FOR v_item IN SELECT * FROM public.sale_items WHERE sale_id = p_sale_id LOOP
    UPDATE public.products
    SET current_stock = current_stock + v_item.quantity
    WHERE id = v_item.product_id
    RETURNING current_stock INTO v_new_stock;

    INSERT INTO public.inventory_movements (
      business_id, product_id, movement_type, quantity_delta,
      unit_cost_paise, stock_after, reference_type, reference_id, note, created_by
    ) VALUES (
      v_sale.business_id, v_item.product_id, 'reversal', v_item.quantity,
      v_item.unit_cost_snapshot_paise, v_new_stock, 'sale_reversal', p_sale_id,
      COALESCE(p_reason, 'Sale reversed'), v_uid
    );
  END LOOP;

  UPDATE public.sales SET status = 'reversed', notes = COALESCE(notes || ' | ', '') || 'Reversed: ' || COALESCE(p_reason, '') WHERE id = p_sale_id;
  RETURN true;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. Row Level Security (RLS) on ALL exposed tables
-- ----------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY profiles_select ON public.profiles FOR SELECT
  USING (id = auth.uid() OR private.is_platform_admin());
CREATE POLICY profiles_update_self ON public.profiles FOR UPDATE
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Businesses
CREATE POLICY businesses_select ON public.businesses FOR SELECT
  USING (private.is_business_member(id) OR private.is_platform_admin());
CREATE POLICY businesses_update_owner ON public.businesses FOR UPDATE
  USING (private.is_business_owner(id) OR private.is_platform_admin());

-- Business members
CREATE POLICY members_select ON public.business_members FOR SELECT
  USING (user_id = auth.uid() OR private.is_business_owner(business_id) OR private.is_platform_admin());
CREATE POLICY members_manage_owner ON public.business_members FOR ALL
  USING (private.is_business_owner(business_id))
  WITH CHECK (private.is_business_owner(business_id));

-- Platform admins (read self or other active admin; NO client writes allowed)
CREATE POLICY admins_select ON public.platform_admins FOR SELECT
  USING (user_id = auth.uid() OR private.is_platform_admin());

-- Tenant-scoped policies
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'business_settings', 'categories', 'customers', 'products',
    'inventory_movements', 'sales', 'notifications', 'ai_conversations'
  ] LOOP
    EXECUTE format('CREATE POLICY %I_select ON public.%I FOR SELECT USING (private.is_business_member(business_id))', tbl, tbl);
  END LOOP;

  FOREACH tbl IN ARRAY ARRAY[
    'business_settings', 'categories', 'suppliers', 'customers', 'products',
    'invoices', 'expenses', 'customer_payments', 'supplier_payments', 'purchase_orders'
  ] LOOP
    EXECUTE format('CREATE POLICY %I_owner_write ON public.%I FOR ALL USING (private.is_business_owner(business_id)) WITH CHECK (private.is_business_owner(business_id))', tbl, tbl);
  END LOOP;

  FOREACH tbl IN ARRAY ARRAY[
    'suppliers', 'invoices', 'expenses', 'customer_payments', 'supplier_payments', 'purchase_orders'
  ] LOOP
    EXECUTE format('CREATE POLICY %I_owner_select ON public.%I FOR SELECT USING (private.is_business_owner(business_id))', tbl, tbl);
  END LOOP;
END $$;

CREATE POLICY invoice_items_owner ON public.invoice_items FOR ALL
  USING (EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_id AND private.is_business_owner(i.business_id)));

CREATE POLICY sale_items_member_select ON public.sale_items FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.sales s WHERE s.id = sale_id AND private.is_business_member(s.business_id)));

CREATE POLICY po_items_owner ON public.purchase_order_items FOR ALL
  USING (EXISTS (SELECT 1 FROM public.purchase_orders po WHERE po.id = purchase_order_id AND private.is_business_owner(po.business_id)));

CREATE POLICY ai_messages_member ON public.ai_messages FOR ALL
  USING (EXISTS (SELECT 1 FROM public.ai_conversations c WHERE c.id = conversation_id AND private.is_business_member(c.business_id)));

CREATE POLICY ai_usage_admin_select ON public.ai_usage_logs FOR SELECT
  USING (private.is_platform_admin() OR (business_id IS NOT NULL AND private.is_business_owner(business_id)));

CREATE POLICY audit_logs_admin_select ON public.audit_logs FOR SELECT
  USING (private.is_platform_admin());

-- Private storage bucket for invoices & shop logos
INSERT INTO storage.buckets (id, name, public)
VALUES ('vyapar-invoices', 'vyapar-invoices', false),
       ('vyapar-logos', 'vyapar-logos', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY invoice_storage_owner ON storage.objects FOR ALL
  USING (bucket_id = 'vyapar-invoices' AND private.is_business_owner((storage.foldername(name))[1]::UUID))
  WITH CHECK (bucket_id = 'vyapar-invoices' AND private.is_business_owner((storage.foldername(name))[1]::UUID));

-- Cashier-safe product view (hides purchase_cost_paise)
CREATE OR REPLACE VIEW public.cashier_products_view AS
SELECT id, business_id, category_id, name, sku, barcode, unit, selling_price_paise, current_stock, image_url, is_archived
FROM public.products;

GRANT SELECT ON public.cashier_products_view TO authenticated;
