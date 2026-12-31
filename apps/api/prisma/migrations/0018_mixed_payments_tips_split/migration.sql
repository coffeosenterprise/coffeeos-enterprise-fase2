-- Fase 8: Pagos Mixtos, Propinas y División de Cuentas
ALTER TABLE sales
  ADD COLUMN IF NOT EXISTS tip_amount numeric(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cash_amount numeric(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS card_amount numeric(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS transfer_amount numeric(12, 2) NOT NULL DEFAULT 0;

ALTER TABLE cash_sessions
  ADD COLUMN IF NOT EXISTS tips_total numeric(12, 2) NOT NULL DEFAULT 0;
