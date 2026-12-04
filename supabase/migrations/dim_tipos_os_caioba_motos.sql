-- Tipos de O.S. da Caiobá Motos (MicroWork) — planilha "Configurações Tabelas Power BI.xlsx", aba dTipoOS (03/12/2026).
-- Usados pela Sintonia do Dia para levar o realizado das Motos a Departamento › Setor (todos Oficina › Mecânica,
-- "Setor do Faturamento" da planilha). Tipo Interno = coluna "Tipo OS" da planilha. Não duplica se rodar de novo.
INSERT INTO dim_tipos_os (agrupamento_empresa_id, agrupamento_nome, departamento_id, departamento_nome, codigo, tipo_os, sigla,
                          classificacao, setor_servico, tipo_setor_servico, tipo_interno, nti_entra_custo, ativo)
SELECT '3d942f69-7f0e-4f1c-bbc0-45a00ca0de85', 'Caiobá Motos', 'd549c5fc-79dd-4346-bfd9-cbef8e902a3f', 'OFICINA',
       v.codigo, v.tipo_os, v.sigla, v.classificacao, 'Mecânica', 'Mecânica', v.tipo_interno, true, true
FROM (VALUES
  (1,  '1ª REVISÃO GRATUITA',             'REV1',  'Revisão Gratuita',   'Revisão Gratuita'),
  (2,  '1ª REVISÃO GRATUITA EXPRESSO',    'EREV1', 'Revisão Gratuita',   'Revisão Gratuita'),
  (3,  '2ª REVISÃO GRATUITA',             'REV2',  'Revisão Gratuita',   'Revisão Gratuita'),
  (4,  '2ª REVISÃO GRATUITA EXPRESSO',    'EREV2', 'Revisão Gratuita',   'Revisão Gratuita'),
  (13, 'ACESSÓRIOS',                      'ACE1',  'Cliente',            'Cliente'),
  (31, 'BRINDE/BONIFICAÇÃO',              'INT6',  'Departamento',       'Interna'),
  (22, 'DIAGNÓSTICO',                     'DIA',   'Cliente',            'Cliente'),
  (33, 'GARANTIA - CAMPANHA DE SERVIÇOS', 'GCS',   'Garantia',           'Garantia'),
  (23, 'GARANTIA - CORTESIA',             'GAR3',  'Garantia',           'Garantia'),
  (8,  'GARANTIA - MOTO 0KM',             'GAR5',  'Garantia',           'Garantia'),
  (9,  'GARANTIA - NORMAL',               'GAR1',  'Garantia',           'Garantia'),
  (12, 'GARANTIA - RECALL',               'GAR4',  'Garantia',           'Garantia'),
  (35, 'INTERNA - ADMINISTRATIVA',        'INT8',  'Departamento',       'Interna Administração'),
  (28, 'INTERNA - MOTO NOVA',             'INT4',  'Departamento',       'Interna Novos'),
  (19, 'INTERNA - MOTO SEMINOVAS',        'INT2',  'Departamento',       'Interna Usados'),
  (27, 'INTERNA - OFICINA',               'INT3',  'Departamento',       'Interna Pós Vendas'),
  (15, 'INTERNA - RETRABALHO',            'RET',   'Departamento',       'Interna Pós Vendas'),
  (32, 'INTERNA - SERVIÇOS',              'INT0',  'Departamento',       'Interna Pós Vendas'),
  (30, 'INTERNA - TEST DRIVE',            'INT5',  'Departamento',       'Interna Novos'),
  (25, 'ÓLEO GRATUITO HONDA',             'INT1',  'Departamento',       'Interna Pós Vendas'),
  (21, 'REVISÃO DE ENTREGA',              'ENT',   'Revisão de Entrega', 'Revisão de Entrega'),
  (5,  'REVISÃO PERIÓDICA',               'PER',   'Cliente',            'Cliente'),
  (34, 'REVISAO PERIODICA - CORREIO',     'COR',   'Cliente',            'Cliente'),
  (16, 'SEGURADORA',                      'SEG1',  'Seguradora',         'Seguradora'),
  (17, 'SEGURADORA - FRANQUIA',           'FRA',   'Seguradora',         'Seguradora'),
  (36, 'SEGURADORA - MOTO 0KM',           'SEG2',  'Seguradora',         'Seguradora'),
  (6,  'SERVIÇO CLIENTE',                 'EXT1',  'Cliente',            'Cliente'),
  (7,  'SERVIÇO EXPRESSO',                'EXP',   'Cliente',            'Box Express'),
  (37, 'ORÇAMENTO',                       'ORC',   'Cliente',            'Cliente')
) AS v(codigo, tipo_os, sigla, classificacao, tipo_interno)
WHERE NOT EXISTS (
  SELECT 1 FROM dim_tipos_os t
  WHERE t.agrupamento_empresa_id = '3d942f69-7f0e-4f1c-bbc0-45a00ca0de85' AND upper(t.sigla) = upper(v.sigla)
);
