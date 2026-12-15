-- Controle de Armazenamento de Veículos Novos › ações separadas no Grupo de Acessos (15/12/2026).
-- Antes: 'registrar_inspecao' liberava inspeção, partida semanal e observações; 'configurar' liberava alerta e regras.
-- Agora cada botão tem a sua ação (src/config/acoesMenu.js):
--   registrar_partida    → arm_partidas      (Partida semanal)
--   registrar_observacao → arm_observacoes   (Observações / ocorrências)
--   configurar           → arm_config: alerta por e-mail (email_ativo, horario_envio, destinatarios_ids)
--   configurar_regras    → arm_config: regras do armazenamento (regras, regras_em, regras_por)
-- Na data da troca nenhum grupo tinha ações deste menu liberadas (permissoes_grupo_acoes vazia para ele): nada a migrar.

-- 1) Partida semanal e observações: cada tabela com a sua ação
DROP POLICY IF EXISTS escrita ON arm_partidas;
CREATE POLICY escrita ON arm_partidas FOR ALL TO authenticated
  USING ((SELECT sec_tem_acao('armazenamento-veiculos', 'registrar_partida')) AND veiculo_id IN (SELECT id FROM arm_veiculos))
  WITH CHECK ((SELECT sec_tem_acao('armazenamento-veiculos', 'registrar_partida')) AND veiculo_id IN (SELECT id FROM arm_veiculos));

DROP POLICY IF EXISTS escrita ON arm_observacoes;
CREATE POLICY escrita ON arm_observacoes FOR ALL TO authenticated
  USING ((SELECT sec_tem_acao('armazenamento-veiculos', 'registrar_observacao')) AND veiculo_id IN (SELECT id FROM arm_veiculos))
  WITH CHECK ((SELECT sec_tem_acao('armazenamento-veiculos', 'registrar_observacao')) AND veiculo_id IN (SELECT id FROM arm_veiculos));

-- 2) arm_config: atualiza quem tem configurar OU configurar_regras; o gatilho confere coluna por coluna.
--    Backend (service_role, sem usuário logado) continua livre (leitura do estoque, reserva do dia do e-mail).
DROP POLICY IF EXISTS editar ON arm_config;
CREATE POLICY editar ON arm_config FOR UPDATE TO authenticated
  USING ((SELECT sec_tem_acao('armazenamento-veiculos', 'configurar')) OR (SELECT sec_tem_acao('armazenamento-veiculos', 'configurar_regras')))
  WITH CHECK ((SELECT sec_tem_acao('armazenamento-veiculos', 'configurar')) OR (SELECT sec_tem_acao('armazenamento-veiculos', 'configurar_regras')));

CREATE OR REPLACE FUNCTION arm_config_confere_acao() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF (NEW.email_ativo, NEW.horario_envio, NEW.destinatarios_ids) IS DISTINCT FROM (OLD.email_ativo, OLD.horario_envio, OLD.destinatarios_ids)
     AND NOT sec_tem_acao('armazenamento-veiculos', 'configurar') THEN
    RAISE EXCEPTION 'Sem permissão para alterar o alerta por e-mail do armazenamento';
  END IF;
  IF NEW.regras IS DISTINCT FROM OLD.regras AND NOT sec_tem_acao('armazenamento-veiculos', 'configurar_regras') THEN
    RAISE EXCEPTION 'Sem permissão para alterar as regras do armazenamento';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS arm_config_confere_acao ON arm_config;
CREATE TRIGGER arm_config_confere_acao BEFORE UPDATE ON arm_config FOR EACH ROW EXECUTE FUNCTION arm_config_confere_acao();

NOTIFY pgrst, 'reload schema';
