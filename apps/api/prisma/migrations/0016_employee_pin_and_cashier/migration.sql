-- Fase 6: Empleados con Llave/PIN, Cajero en Ticket y Login por Correo
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS pin_hash text;

ALTER TABLE sales
  ADD COLUMN IF NOT EXISTS cashier_name text;

-- Función SECURITY DEFINER para resolver el slug del negocio por correo
-- cuando el usuario inicia sesión desde otro dispositivo sin recordar su identificador.
CREATE OR REPLACE FUNCTION resolve_tenant_slug_by_email(p_email text)
RETURNS TABLE(slug text)
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT t.slug
  FROM users u
  JOIN tenants t ON t.id = u.tenant_id
  WHERE LOWER(u.email) = LOWER(TRIM(p_email))
    AND u.deleted_at IS NULL
    AND u.status = 'active'
    AND t.status = 'active'
  ORDER BY u.created_at ASC;
$$;
