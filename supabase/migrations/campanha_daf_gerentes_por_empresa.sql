-- Campanha Pós-Venda - DAF (28/12/2026, pedido do usuário): cada gerente na sua empresa.
-- Regras de out/2026 (trimestral: valem para out, nov e dez).
--   Campo Grande: Gerente Geral de Pós-Vendas (R$ 2.000 / supermeta R$ 2.500), quadro GERENTE GERAL PÓS-VENDAS.
--   Dourados e Três Lagoas: Gerente de Filial (R$ 2.000 / R$ 2.400). Chapadão do Sul: R$ 1.500 / R$ 1.800.
-- A opção CAIOBÁ TRUCKS sai da campanha. As lojas seguem o Bônus-alvo de CG; só a linha "gerente" é própria.
DO $$
DECLARE d jsonb; r record; fora jsonb := '["DOU","TL","CS"]';
BEGIN
  SELECT dados INTO STRICT d FROM fato_campanha_regras WHERE ano=2026 AND mes=10 AND unidade='CG' FOR UPDATE;
  d := jsonb_set(d, '{gruposBonus,CG,gerentegeralpv}', '{"nome":"Gerente Geral de Pós-Vendas","cargos":["GERENTE GERAL DE POS-VENDAS"],"meta":2000,"supermeta":2500}');
  d := jsonb_set(d, '{quadroLinha,CG,gerentegeralpv}', '{"bloco":"servicos","quadro":"GERENTE GERAL PÓS-VENDAS","individual":false}');
  d := jsonb_set(d, '{resultadoSemanal,CG,gerentegeralpv}', 'false');
  d := jsonb_set(d, '{linhasForaVinculo}', ((d->'linhasForaVinculo') - 'gerente') || jsonb_build_object('gerentegeralpv', fora));
  UPDATE fato_campanha_regras SET dados=d, atualizado_em=now() WHERE ano=2026 AND mes=10 AND unidade='CG';

  FOR r IN SELECT * FROM (VALUES
      ('DOU','GERENTE DE FILIAL - TRUCKS DOURADOS','GERENTE FILIAL - DOURADOS',2000,2400),
      ('TL','GERENTE DE FILIAL - TRUCKS TRES LAGOAS','GERENTE FILIAL - TRÊS LAGOAS',2000,2400),
      ('CS','GERENTE DE FILIAL','GERENTE FILIAL - CHAPADÃO DO SUL',1500,1800)) v(u,cargo,quadro,meta,sup) LOOP
    SELECT dados INTO STRICT d FROM fato_campanha_regras WHERE ano=2026 AND mes=10 AND unidade=r.u FOR UPDATE;
    d := jsonb_set(d, ARRAY['cargosLinha',r.u,'gerente'], jsonb_build_array(r.cargo));
    d := jsonb_set(d, ARRAY['quadroLinha',r.u,'gerente'], jsonb_build_object('bloco','servicos','quadro',r.quadro,'individual',false));
    d := jsonb_set(d, ARRAY['nomesLinha',r.u,'gerente'], '"Gerente de Filial"');
    d := jsonb_set(d, ARRAY['resultadoSemanal',r.u,'gerente'], 'false');
    d := jsonb_set(d, ARRAY['funcoes','gerente','alvo',r.u], to_jsonb(r.meta));
    d := jsonb_set(d, ARRAY['funcoes','gerente','supermeta',r.u], to_jsonb(r.sup));
    d := d #- ARRAY['linhasRemovidas',r.u,'gerente'];
    IF NOT coalesce(d->'linhasProprias','[]') ? 'gerente' THEN
      d := jsonb_set(d, '{linhasProprias}', coalesce(d->'linhasProprias','[]') || '["gerente"]');
    END IF;
    UPDATE fato_campanha_regras SET dados=d, atualizado_em=now() WHERE ano=2026 AND mes=10 AND unidade=r.u;
  END LOOP;

  UPDATE campanha_pv SET unidades = array_remove(unidades,'TRUCKS'), atualizado_em=now() WHERE principal;
END $$;
