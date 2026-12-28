-- ============================================================
-- MÓDULO: Matriz KPIs — Pesos dos indicadores MÊS A MÊS por ano (26/12/2026)
-- Cadastro na engrenagem ao lado de "Peso" (Matrizes DAF e Honda); a coluna Peso da tabela é só leitura e
-- aparece dentro de cada mês. Peso em fração (0-1), como kpi_pesos.
-- Só o backend (service role) lê e grava: RLS ligado, sem política para anon/authenticated.
-- ============================================================

CREATE TABLE IF NOT EXISTS kpi_pesos_mes (
  bloco          text NOT NULL,
  titulo_gerente text NOT NULL,
  kpi_id         integer NOT NULL,
  ano            integer NOT NULL CHECK (ano BETWEEN 2020 AND 2100),
  mes            integer NOT NULL CHECK (mes BETWEEN 1 AND 12),
  peso           numeric NOT NULL CHECK (peso >= 0 AND peso <= 1),
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  atualizado_por text,
  PRIMARY KEY (bloco, titulo_gerente, kpi_id, ano, mes)
);

ALTER TABLE kpi_pesos_mes ENABLE ROW LEVEL SECURITY;

-- Pesos de hoje (kpi_pesos, sem ano/mês) viram os de jan a dez de 2026 (decisão do usuário, 26/12/2026).
-- 2027 em diante começa em branco. kpi_pesos fica como estava (não é mais lida pela Matriz).
INSERT INTO kpi_pesos_mes (bloco, titulo_gerente, kpi_id, ano, mes, peso)
SELECT p.bloco, p.titulo_gerente, p.kpi_id, 2026, m, p.peso
FROM kpi_pesos p CROSS JOIN generate_series(1, 12) AS m
ON CONFLICT (bloco, titulo_gerente, kpi_id, ano, mes) DO NOTHING;
