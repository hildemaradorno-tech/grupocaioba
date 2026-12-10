-- Controle de Frota › Multas (10/12/2026): o cadastro ficou só com os campos essenciais (pedido do usuário);
-- a data da infração deixou de ser obrigatória. Rodar depois de frota_multas.sql.
ALTER TABLE frota_multas ALTER COLUMN data_infracao DROP NOT NULL;
NOTIFY pgrst, 'reload schema';
