-- Suporte › Manuais › Orientações Sistema Dattos (08/12/2026): segundo manual nas tabelas sup_manual_*.
-- As regras passam a valer por manual: cada um exige o próprio menu (ler) e a própria ação "editar" (gravar).
-- Manual novo = incluir mais uma linha em cada OR das policies de sup_manual_topicos e nas de escrita.

DROP POLICY IF EXISTS leitura_por_menu ON sup_manual_topicos;
CREATE POLICY leitura_por_menu ON sup_manual_topicos FOR SELECT TO authenticated
  USING ((manual = 'dealernet' AND (SELECT sec_tem_menu('suporte/manual-dealernet')))
      OR (manual = 'dattos'    AND (SELECT sec_tem_menu('suporte/manual-dattos'))));

DROP POLICY IF EXISTS escrita_por_acao ON sup_manual_topicos;
CREATE POLICY escrita_por_acao ON sup_manual_topicos FOR ALL TO authenticated
  USING ((manual = 'dealernet' AND (SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')))
      OR (manual = 'dattos'    AND (SELECT sec_tem_acao('suporte/manual-dattos', 'editar'))))
  WITH CHECK ((manual = 'dealernet' AND (SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')))
      OR (manual = 'dattos'    AND (SELECT sec_tem_acao('suporte/manual-dattos', 'editar'))));

-- Passos e arquivos seguem o tópico: só lê quem enxerga o tópico (a policy de sup_manual_topicos vale na subconsulta).
DROP POLICY IF EXISTS leitura_por_menu ON sup_manual_passos;
CREATE POLICY leitura_por_menu ON sup_manual_passos FOR SELECT TO authenticated
  USING (topico_id IN (SELECT t.id FROM sup_manual_topicos t));

DROP POLICY IF EXISTS escrita_por_acao ON sup_manual_passos;
CREATE POLICY escrita_por_acao ON sup_manual_passos FOR ALL TO authenticated
  USING (topico_id IN (SELECT t.id FROM sup_manual_topicos t
    WHERE (t.manual = 'dealernet' AND (SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')))
       OR (t.manual = 'dattos'    AND (SELECT sec_tem_acao('suporte/manual-dattos', 'editar')))))
  WITH CHECK (topico_id IN (SELECT t.id FROM sup_manual_topicos t
    WHERE (t.manual = 'dealernet' AND (SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')))
       OR (t.manual = 'dattos'    AND (SELECT sec_tem_acao('suporte/manual-dattos', 'editar')))));

-- Arquivos: a 1ª pasta do caminho é o id do tópico.
DROP POLICY IF EXISTS suporte_manuais_select ON storage.objects;
CREATE POLICY suporte_manuais_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'suporte-manuais' AND (storage.foldername(name))[1] IN (SELECT t.id::text FROM public.sup_manual_topicos t));

DROP POLICY IF EXISTS suporte_manuais_insert ON storage.objects;
CREATE POLICY suporte_manuais_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'suporte-manuais' AND (storage.foldername(name))[1] IN (SELECT t.id::text FROM public.sup_manual_topicos t
    WHERE (t.manual = 'dealernet' AND (SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')))
       OR (t.manual = 'dattos'    AND (SELECT sec_tem_acao('suporte/manual-dattos', 'editar')))));

DROP POLICY IF EXISTS suporte_manuais_delete ON storage.objects;
CREATE POLICY suporte_manuais_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'suporte-manuais' AND (storage.foldername(name))[1] IN (SELECT t.id::text FROM public.sup_manual_topicos t
    WHERE (t.manual = 'dealernet' AND (SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')))
       OR (t.manual = 'dattos'    AND (SELECT sec_tem_acao('suporte/manual-dattos', 'editar')))));

NOTIFY pgrst, 'reload schema';
