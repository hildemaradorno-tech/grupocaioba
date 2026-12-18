-- Custos de Projetos: status "Nota fiscal emitida" (18/12/2026).
-- Ao gravar uma fatura/NF importada, os custos conciliados (vinculados ou criados na importação) ficam com este status.
ALTER TABLE proj_custos_lancamentos DROP CONSTRAINT IF EXISTS proj_custos_lancamentos_status_chk;
ALTER TABLE proj_custos_lancamentos
  ADD CONSTRAINT proj_custos_lancamentos_status_chk CHECK (status IN ('em_andamento', 'concluido', 'nf_emitida'));

-- custos que já estão vinculados a um documento passam para o novo status
UPDATE proj_custos_lancamentos SET status = 'nf_emitida', atualizado_em = now()
WHERE documento_id IS NOT NULL AND status <> 'nf_emitida';

NOTIFY pgrst, 'reload schema';
