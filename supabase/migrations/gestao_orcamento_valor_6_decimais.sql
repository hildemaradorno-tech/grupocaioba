-- Metas do orçamento com 6 casas decimais (antes numeric(16,2) arredondava cada célula e o total ficava
-- alguns centavos diferente do Excel / Power BI). A view depende da coluna: recriada igual, com as mesmas permissões.
begin;
drop view if exists vw_ctb_orcamento;

alter table ctb_orcamento_valores alter column valor type numeric(20,6);

create view vw_ctb_orcamento with (security_invoker = true) as
SELECT v.id AS orcamento_id,
    l.id AS linha_id,
    v.competencia,
    EXTRACT(year FROM v.competencia)::integer AS ano,
    EXTRACT(month FROM v.competencia)::integer AS mes,
    v.valor,
    e.id AS empresa_id,
    e.codigo_empresa,
    e.sigla_empresa,
    COALESCE(e.empresa_fantasia, e.nome_empresa) AS empresa,
    l.conta_id,
    l.conta_codigo,
    COALESCE(pc.descricao, l.conta_descricao) AS conta_descricao,
    pc.tipo AS conta_tipo,
    pc.demonstrativo,
    pc.codigo_grupo_dre,
    pc.linha_dre_efetiva AS linha_dre,
    cv.id AS cr_visual_id,
    cv.codigo AS cr_visual_codigo,
    cv.descricao AS cr_visual,
    l.centro_texto,
    l.grupo_arquivo,
    v.atualizado_por,
    v.atualizado_em,
        CASE
            WHEN l.cr_visual_id IS NOT NULL THEN 'ORCAMENTO'::text
            WHEN pc.cr_visual_id IS NOT NULL THEN 'CONTA'::text
            ELSE NULL::text
        END AS cr_visual_origem
   FROM ctb_orcamento_valores v
     JOIN ctb_orcamento_linhas l ON l.id = v.linha_id
     JOIN dim_empresas e ON e.id = l.empresa_id
     LEFT JOIN vw_ctb_plano_contas pc ON pc.conta_id = l.conta_id
     LEFT JOIN ctb_cr_visuais cv ON cv.id = COALESCE(l.cr_visual_id, pc.cr_visual_id);

grant all on vw_ctb_orcamento to authenticated, service_role;
commit;
