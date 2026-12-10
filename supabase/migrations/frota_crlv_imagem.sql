-- Controle de Frota (10/12/2026): todo documento aceita PDF, JPG ou PNG (o CRLV-e era só PDF).
-- A leitura automática continua só no PDF; imagem fica para a conferência de outra pessoa.
-- O limite de 2 MB é conferido no backend (o bucket aceita até 5 MB).
UPDATE storage.buckets SET allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png'] WHERE id = 'frota-crlv';
