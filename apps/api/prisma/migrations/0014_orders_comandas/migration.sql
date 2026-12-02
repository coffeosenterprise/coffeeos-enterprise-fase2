CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  branch_id uuid NOT NULL,
  terminal_id uuid,
  folio serial,
  table_name text NOT NULL,
  customer_name text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'printed', 'closed', 'cancelled')),
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  created_by_user_id uuid,
  sale_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  printed_at timestamptz,
  closed_at timestamptz,
  CONSTRAINT orders_id_tenant_unique UNIQUE (id, tenant_id),
  CONSTRAINT orders_branch_tenant_fk
    FOREIGN KEY (branch_id, tenant_id)
    REFERENCES branches(id, tenant_id) ON DELETE CASCADE
);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  order_id uuid NOT NULL,
  product_id uuid NOT NULL,
  product_name text NOT NULL,
  unit_price numeric(12,2) NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  subtotal numeric(12,2) NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_items_id_tenant_unique UNIQUE (id, tenant_id),
  CONSTRAINT order_items_order_tenant_fk
    FOREIGN KEY (order_id, tenant_id)
    REFERENCES orders(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT order_items_product_tenant_fk
    FOREIGN KEY (product_id, tenant_id)
    REFERENCES products(id, tenant_id)
);

CREATE TABLE order_item_modifiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  order_item_id uuid NOT NULL,
  modifier_option_id uuid NOT NULL,
  name text NOT NULL,
  price_delta numeric(12,2) NOT NULL DEFAULT 0,
  CONSTRAINT order_item_modifiers_id_tenant_unique UNIQUE (id, tenant_id),
  CONSTRAINT order_item_modifiers_item_tenant_fk
    FOREIGN KEY (order_item_id, tenant_id)
    REFERENCES order_items(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT order_item_modifiers_option_tenant_fk
    FOREIGN KEY (modifier_option_id, tenant_id)
    REFERENCES modifier_options(id, tenant_id)
);

CREATE INDEX orders_tenant_idx ON orders(tenant_id);
CREATE INDEX orders_branch_status_idx ON orders(branch_id, status);
CREATE INDEX orders_created_at_idx ON orders(created_at);

CREATE INDEX order_items_tenant_idx ON order_items(tenant_id);
CREATE INDEX order_items_order_idx ON order_items(order_id);

CREATE INDEX order_item_modifiers_tenant_idx ON order_item_modifiers(tenant_id);
CREATE INDEX order_item_modifiers_item_idx ON order_item_modifiers(order_item_id);

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_orders ON orders
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid);

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_order_items ON order_items
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid);

ALTER TABLE order_item_modifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_item_modifiers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_order_item_modifiers ON order_item_modifiers
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE
  ON orders, order_items, order_item_modifiers
  TO coffeeos_app;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO coffeeos_app;
