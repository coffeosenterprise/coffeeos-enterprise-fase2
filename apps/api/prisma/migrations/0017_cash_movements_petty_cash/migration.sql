-- Fase 7: Caja Chica (Entradas y Retiros de Efectivo)
ALTER TABLE cash_sessions
  ADD COLUMN IF NOT EXISTS cash_in_total numeric(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cash_out_total numeric(12, 2) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS cash_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  cash_session_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  actor_name text,
  type text NOT NULL CHECK (type IN ('in', 'out')),
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_cash_movements_session FOREIGN KEY (cash_session_id, tenant_id) REFERENCES cash_sessions(id, tenant_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cash_movements_tenant ON cash_movements(tenant_id);
CREATE INDEX IF NOT EXISTS idx_cash_movements_session ON cash_movements(cash_session_id);

ALTER TABLE cash_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_cash_movements ON cash_movements;
CREATE POLICY tenant_isolation_cash_movements ON cash_movements
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'coffeeos_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON cash_movements TO coffeeos_app;
  END IF;
END $$;
