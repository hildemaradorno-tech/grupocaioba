-- Empresas de que o usuário faz parte (uma, várias ou um grupo inteiro: Caiobá Trucks, Caiobá Motos…) —
-- só informativo na tela Usuários, não interfere na liberação de acessos.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS empresas_vinculo uuid[] NOT NULL DEFAULT '{}';
-- (substitui a coluna agrupamento_empresa_id criada antes no mesmo dia)
UPDATE usuarios u SET empresas_vinculo = ARRAY(SELECT e.id FROM dim_empresas e WHERE e.agrupamento_empresa_id = u.agrupamento_empresa_id)
WHERE EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'usuarios' AND column_name = 'agrupamento_empresa_id')
  AND u.agrupamento_empresa_id IS NOT NULL;
ALTER TABLE usuarios DROP COLUMN IF EXISTS agrupamento_empresa_id;
