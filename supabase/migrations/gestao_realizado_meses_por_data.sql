-- Livro Razão: lançamentos vão para o mês da SUA data (não mais o mês do nome do arquivo). Alguns arquivos trazem
-- vários meses (ex.: 05.2026 das Trucks com maio, junho e julho, existindo também os de 06 e 07). Se o mês tem
-- arquivo próprio, a parte repetida é ignorada. Cada arquivo guarda as datas que cobre e os meses de fora que trouxe,
-- para o alerta "Arquivos do Razão a corrigir" na DRE Gerencial.
alter table ctb_realizado_arquivos add column if not exists data_min date;
alter table ctb_realizado_arquivos add column if not exists data_max date;
-- [{ "mes": "2026-06-01", "ignorado": true }, ...] — meses diferentes do nome do arquivo
alter table ctb_realizado_arquivos add column if not exists meses_outros jsonb;
