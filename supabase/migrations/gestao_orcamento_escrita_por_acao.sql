-- ============================================================
-- Orçamento (28/12/2026): gravação conferida pela AÇÃO do Grupo de Acessos (gestao/orcamentos), não só pelo menu.
-- Antes: a política "por_modulo" (FOR ALL) deixava APAGAR linhas e valores do orçamento quem tivesse qualquer menu
-- de Gestão (o USING só pedia 'gestao/'), direto pelo banco, sem passar pela tela.
-- Agora: políticas RESTRICTIVE por comando, somadas (AND) às que já existem — ler continua igual.
--   ctb_orcamento_valores  incluir/alterar → 'editar' OU 'incluir'   (digitar meta, Copiar Real, Incluir Conta)
--                          apagar          → 'editar' OU 'excluir'   (limpar célula = editar; Excluir contas)
--   ctb_orcamento_linhas   incluir         → 'editar' OU 'incluir'   (1º valor numa linha "sem meta" cria a linha)
--                          alterar         → 'centro'                (Definir / alterar Centro de Resultado)
--                          apagar          → 'excluir'
--   ctb_orcamento_ocultas  incluir/alterar/apagar → 'excluir'
-- Admin passa sempre (sec_tem_acao já considera sec_is_admin). Importações feitas pelo CLI/service role não passam
-- por RLS; exclusões em cascata (FK) também não.
-- ============================================================

-- ctb_orcamento_valores
DROP POLICY IF EXISTS incluir_exige_acao ON ctb_orcamento_valores;
CREATE POLICY incluir_exige_acao ON ctb_orcamento_valores AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((SELECT sec_tem_acao('gestao/orcamentos', 'editar')) OR (SELECT sec_tem_acao('gestao/orcamentos', 'incluir')));
DROP POLICY IF EXISTS alterar_exige_acao ON ctb_orcamento_valores;
CREATE POLICY alterar_exige_acao ON ctb_orcamento_valores AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((SELECT sec_tem_acao('gestao/orcamentos', 'editar')) OR (SELECT sec_tem_acao('gestao/orcamentos', 'incluir')))
  WITH CHECK ((SELECT sec_tem_acao('gestao/orcamentos', 'editar')) OR (SELECT sec_tem_acao('gestao/orcamentos', 'incluir')));
DROP POLICY IF EXISTS excluir_exige_acao ON ctb_orcamento_valores;
CREATE POLICY excluir_exige_acao ON ctb_orcamento_valores AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT sec_tem_acao('gestao/orcamentos', 'editar')) OR (SELECT sec_tem_acao('gestao/orcamentos', 'excluir')));

-- ctb_orcamento_linhas
DROP POLICY IF EXISTS incluir_exige_acao ON ctb_orcamento_linhas;
CREATE POLICY incluir_exige_acao ON ctb_orcamento_linhas AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((SELECT sec_tem_acao('gestao/orcamentos', 'editar')) OR (SELECT sec_tem_acao('gestao/orcamentos', 'incluir')));
DROP POLICY IF EXISTS alterar_exige_acao ON ctb_orcamento_linhas;
CREATE POLICY alterar_exige_acao ON ctb_orcamento_linhas AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((SELECT sec_tem_acao('gestao/orcamentos', 'centro')))
  WITH CHECK ((SELECT sec_tem_acao('gestao/orcamentos', 'centro')));
DROP POLICY IF EXISTS excluir_exige_acao ON ctb_orcamento_linhas;
CREATE POLICY excluir_exige_acao ON ctb_orcamento_linhas AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT sec_tem_acao('gestao/orcamentos', 'excluir')));

-- ctb_orcamento_ocultas
DROP POLICY IF EXISTS incluir_exige_acao ON ctb_orcamento_ocultas;
CREATE POLICY incluir_exige_acao ON ctb_orcamento_ocultas AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((SELECT sec_tem_acao('gestao/orcamentos', 'excluir')));
DROP POLICY IF EXISTS alterar_exige_acao ON ctb_orcamento_ocultas;
CREATE POLICY alterar_exige_acao ON ctb_orcamento_ocultas AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((SELECT sec_tem_acao('gestao/orcamentos', 'excluir')))
  WITH CHECK ((SELECT sec_tem_acao('gestao/orcamentos', 'excluir')));
DROP POLICY IF EXISTS excluir_exige_acao ON ctb_orcamento_ocultas;
CREATE POLICY excluir_exige_acao ON ctb_orcamento_ocultas AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT sec_tem_acao('gestao/orcamentos', 'excluir')));

-- ctb_plano_contas: a política "gestao_centro_conta" (centro padrão da conta pelo Orçamento) deixava quem tinha só o
-- menu do Orçamento alterar qualquer campo do Plano de Contas. Passa a exigir a ação 'centro'.
-- (O Plano de Contas da Controladoria tem políticas próprias, não muda.)
DROP POLICY IF EXISTS gestao_centro_conta ON ctb_plano_contas;
CREATE POLICY gestao_centro_conta ON ctb_plano_contas FOR UPDATE TO authenticated
  USING ((SELECT sec_tem_acao('gestao/orcamentos', 'centro')))
  WITH CHECK ((SELECT sec_tem_acao('gestao/orcamentos', 'centro')));

NOTIFY pgrst, 'reload schema';
