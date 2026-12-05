-- Suporte › Manuais (04/12/2026): material de apoio montado no próprio portal — tópicos com passos,
-- cada passo com texto e, se quiser, um print de tela, um vídeo enviado ou um link de vídeo (YouTube, SharePoint...).
-- A coluna `manual` separa os manuais do grupo ('dealernet' = Manual Sistema Dealer.net); novos manuais usam o mesmo modelo.
-- Ver = quem tem o menu; criar/editar/excluir = ação "editar" do menu (Grupo de Acessos). Admin sempre pode.

CREATE TABLE IF NOT EXISTS sup_manual_topicos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manual         text NOT NULL DEFAULT 'dealernet',
  categoria      text,                        -- ex.: Cadastros, Oficina, Peças, Financeiro
  titulo         text NOT NULL,
  descricao      text,
  ordem          integer NOT NULL DEFAULT 0,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  criado_por     text,
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  atualizado_por text
);
CREATE INDEX IF NOT EXISTS sup_manual_topicos_manual ON sup_manual_topicos (manual, categoria, ordem);

CREATE TABLE IF NOT EXISTS sup_manual_passos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topico_id     uuid NOT NULL REFERENCES sup_manual_topicos(id) ON DELETE CASCADE,
  ordem         integer NOT NULL DEFAULT 0,
  titulo        text,
  texto         text,
  midia_tipo    text CHECK (midia_tipo IN ('imagem', 'video', 'link')),
  path          text,                         -- arquivo no bucket suporte-manuais (imagem/video)
  nome_arquivo  text,
  content_type  text,
  tamanho       integer,
  url           text,                         -- midia_tipo = 'link'
  criado_em     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sup_manual_passos_topico ON sup_manual_passos (topico_id, ordem);

ALTER TABLE sup_manual_topicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE sup_manual_passos  ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS leitura_por_menu ON sup_manual_topicos;
DROP POLICY IF EXISTS escrita_por_acao ON sup_manual_topicos;
CREATE POLICY leitura_por_menu ON sup_manual_topicos FOR SELECT TO authenticated
  USING ((SELECT sec_tem_menu('suporte/manual-dealernet')));
CREATE POLICY escrita_por_acao ON sup_manual_topicos FOR ALL TO authenticated
  USING ((SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')))
  WITH CHECK ((SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')));

DROP POLICY IF EXISTS leitura_por_menu ON sup_manual_passos;
DROP POLICY IF EXISTS escrita_por_acao ON sup_manual_passos;
CREATE POLICY leitura_por_menu ON sup_manual_passos FOR SELECT TO authenticated
  USING ((SELECT sec_tem_menu('suporte/manual-dealernet')));
CREATE POLICY escrita_por_acao ON sup_manual_passos FOR ALL TO authenticated
  USING ((SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')))
  WITH CHECK ((SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')));

-- Bucket privado: prints e vídeos curtos, até 50 MB por arquivo (limite do plano). Vídeo maior: usar link.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('suporte-manuais', 'suporte-manuais', false, 52428800,
        ARRAY['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS suporte_manuais_select ON storage.objects;
DROP POLICY IF EXISTS suporte_manuais_insert ON storage.objects;
DROP POLICY IF EXISTS suporte_manuais_delete ON storage.objects;
CREATE POLICY suporte_manuais_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'suporte-manuais' AND (SELECT sec_tem_menu('suporte/manual-dealernet')));
CREATE POLICY suporte_manuais_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'suporte-manuais' AND (SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')));
CREATE POLICY suporte_manuais_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'suporte-manuais' AND (SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')));

NOTIFY pgrst, 'reload schema';
