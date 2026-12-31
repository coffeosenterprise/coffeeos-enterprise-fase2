-- Fix RLS setting name on cash_movements (app.current_tenant, not app.tenant_id)
ALTER TABLE cash_movements FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_cash_movements ON cash_movements;
CREATE POLICY tenant_isolation_cash_movements ON cash_movements
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid);
