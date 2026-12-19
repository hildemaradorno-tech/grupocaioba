-- Suporte › Manuais (18/12/2026): 'Integração com Pasta SharePoint' passou a ser estático, no código
-- (src/pages/suporte/conteudoSharepointIntegracao.js). Sai do banco: conteúdo e regras de acesso.
-- Os manuais dealernet, dattos e sharepoint-azure continuam iguais. Rodar depois de sup_manual_sharepoint.sql.
BEGIN;

-- os passos saem junto (ON DELETE CASCADE)
DELETE FROM sup_manual_topicos WHERE manual = 'sharepoint-integracao';

DROP POLICY IF EXISTS leitura_por_menu ON sup_manual_topicos;
CREATE POLICY leitura_por_menu ON sup_manual_topicos FOR SELECT TO authenticated
  USING ((manual = 'dealernet' AND ((SELECT sec_tem_menu('suporte/manual-dealernet'))))
      OR (manual = 'dattos' AND ((SELECT sec_tem_menu('suporte/manual-dattos'))))
      OR (manual = 'sharepoint-azure' AND ((SELECT sec_tem_menu('suporte/manual-sharepoint-azure')))));

DROP POLICY IF EXISTS escrita_inserir ON sup_manual_topicos;
CREATE POLICY escrita_inserir ON sup_manual_topicos FOR INSERT TO authenticated
  WITH CHECK ((manual = 'dealernet' AND ((SELECT sec_tem_acao('suporte/manual-dealernet', 'editar'))))
      OR (manual = 'dattos' AND ((SELECT sec_tem_acao('suporte/manual-dattos', 'editar'))))
      OR (manual = 'sharepoint-azure' AND ((SELECT sec_tem_acao('suporte/manual-sharepoint-azure', 'editar')))));

DROP POLICY IF EXISTS escrita_alterar ON sup_manual_topicos;
CREATE POLICY escrita_alterar ON sup_manual_topicos FOR UPDATE TO authenticated
  USING ((manual = 'dealernet' AND ((SELECT sec_tem_acao('suporte/manual-dealernet', 'editar'))))
      OR (manual = 'dattos' AND ((SELECT sec_tem_acao('suporte/manual-dattos', 'editar'))))
      OR (manual = 'sharepoint-azure' AND ((SELECT sec_tem_acao('suporte/manual-sharepoint-azure', 'editar')))))
  WITH CHECK ((manual = 'dealernet' AND ((SELECT sec_tem_acao('suporte/manual-dealernet', 'editar'))))
      OR (manual = 'dattos' AND ((SELECT sec_tem_acao('suporte/manual-dattos', 'editar'))))
      OR (manual = 'sharepoint-azure' AND ((SELECT sec_tem_acao('suporte/manual-sharepoint-azure', 'editar')))));

DROP POLICY IF EXISTS escrita_excluir ON sup_manual_topicos;
CREATE POLICY escrita_excluir ON sup_manual_topicos FOR DELETE TO authenticated
  USING ((manual = 'dealernet' AND ((SELECT sec_tem_acao('suporte/manual-dealernet', 'excluir'))))
      OR (manual = 'dattos' AND ((SELECT sec_tem_acao('suporte/manual-dattos', 'excluir'))))
      OR (manual = 'sharepoint-azure' AND ((SELECT sec_tem_acao('suporte/manual-sharepoint-azure', 'excluir')))));

DROP POLICY IF EXISTS escrita_por_acao ON sup_manual_passos;
CREATE POLICY escrita_por_acao ON sup_manual_passos FOR ALL TO authenticated
  USING (topico_id IN (SELECT t.id FROM public.sup_manual_topicos t WHERE
         (t.manual = 'dealernet' AND ((SELECT sec_tem_acao('suporte/manual-dealernet', 'editar'))))
      OR (t.manual = 'dattos' AND ((SELECT sec_tem_acao('suporte/manual-dattos', 'editar'))))
      OR (t.manual = 'sharepoint-azure' AND ((SELECT sec_tem_acao('suporte/manual-sharepoint-azure', 'editar'))))))
  WITH CHECK (topico_id IN (SELECT t.id FROM public.sup_manual_topicos t WHERE
         (t.manual = 'dealernet' AND ((SELECT sec_tem_acao('suporte/manual-dealernet', 'editar'))))
      OR (t.manual = 'dattos' AND ((SELECT sec_tem_acao('suporte/manual-dattos', 'editar'))))
      OR (t.manual = 'sharepoint-azure' AND ((SELECT sec_tem_acao('suporte/manual-sharepoint-azure', 'editar'))))));

DROP POLICY IF EXISTS suporte_manuais_insert ON storage.objects;
CREATE POLICY suporte_manuais_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'suporte-manuais' AND (storage.foldername(name))[1] IN (SELECT t.id::text FROM public.sup_manual_topicos t WHERE
         (t.manual = 'dealernet' AND ((SELECT sec_tem_acao('suporte/manual-dealernet', 'editar'))))
      OR (t.manual = 'dattos' AND ((SELECT sec_tem_acao('suporte/manual-dattos', 'editar'))))
      OR (t.manual = 'sharepoint-azure' AND ((SELECT sec_tem_acao('suporte/manual-sharepoint-azure', 'editar'))))));

DROP POLICY IF EXISTS suporte_manuais_delete ON storage.objects;
CREATE POLICY suporte_manuais_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'suporte-manuais' AND (storage.foldername(name))[1] IN (SELECT t.id::text FROM public.sup_manual_topicos t WHERE
         (t.manual = 'dealernet' AND ((SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')) OR (SELECT sec_tem_acao('suporte/manual-dealernet', 'excluir'))))
      OR (t.manual = 'dattos' AND ((SELECT sec_tem_acao('suporte/manual-dattos', 'editar')) OR (SELECT sec_tem_acao('suporte/manual-dattos', 'excluir'))))
      OR (t.manual = 'sharepoint-azure' AND ((SELECT sec_tem_acao('suporte/manual-sharepoint-azure', 'editar')) OR (SELECT sec_tem_acao('suporte/manual-sharepoint-azure', 'excluir'))))));

COMMIT;

NOTIFY pgrst, 'reload schema';
