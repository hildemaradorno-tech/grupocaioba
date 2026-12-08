-- Controle de Frota (08/12/2026): administrador pode conferir o CRLV-e que ele mesmo anexou; os demais continuam
-- precisando de outra pessoa. conferido_por_admin é gravado só pelo backend (/api/frota). Rodar depois de frota_licenciamento_crlv.sql.
ALTER TABLE frota_licenciamentos ADD COLUMN IF NOT EXISTS conferido_por_admin boolean NOT NULL DEFAULT false;
ALTER TABLE frota_licenciamentos DROP CONSTRAINT IF EXISTS frota_lic_outra_pessoa;
ALTER TABLE frota_licenciamentos ADD CONSTRAINT frota_lic_outra_pessoa CHECK (
  status <> 'aprovado' OR (conferido_por IS NOT NULL AND conferido_em IS NOT NULL
    AND (conferido_por_admin OR lower(conferido_por) <> lower(criado_por))));
NOTIFY pgrst, 'reload schema';
