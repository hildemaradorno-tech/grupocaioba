-- Suporte › Manuais (04/12/2026): para não pesar no espaço/consumo do Supabase, o bucket aceita só imagem
-- (PNG, JPG, WEBP) de até 2 MB — a tela já comprime os prints antes de enviar (~100-250 KB).
-- Vídeo entra só como link (YouTube, SharePoint...); GIF não é aceito.
UPDATE storage.buckets
   SET file_size_limit = 2097152,
       allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp']
 WHERE id = 'suporte-manuais';
