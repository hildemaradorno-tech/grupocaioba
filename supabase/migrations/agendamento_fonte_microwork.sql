-- BI Agendamento de Serviços: o relatório de agendamentos do MicroWork (Caiobá Motos, 282/135 layout 1023) passa a
-- ficar no cadastro Comissões › Fonte de Dados › MicroWork (dim_fontes_microwork), editável pela tela
-- (pedido do usuário 28/12/2026). ID fixo: o backend (microworkAgendamento.js) procura por ele; sem a linha, usa os
-- valores do próprio código (reserva). Data inicial/final (DataInicio/DataTermino) o sistema calcula sozinho.
-- ON CONFLICT DO NOTHING: rodar de novo não apaga correções feitas pela tela.

INSERT INTO dim_fontes_microwork (id, nome, descricao, idrelatorioconfiguracao, idrelatorioconsulta, idrelatorioconfiguracaoleiaute, idrelatoriousuarioleiaute, ididioma, listaempresas, filtros_fixos, campo_periodo_inicio, campo_periodo_fim, ativo)
VALUES ('7a1c3e10-5b2d-4f6a-9c01-000000000282', 'Relatórios e BI > Serviço > Agendamento > API - AGENDAMENTOS',
  'BI Agendamento de Serviços (Caiobá Motos): agendamentos pela data da recepção — tipo, situação (compareceu, no-show, cancelado), cliente, chassi, agendador',
  282, 135, 282, 1023, 1, '[1,2,13,4,5,6,8,9,10,11,12,16,14,15]'::jsonb,
  'Segmento=null;TipoOS=null;Modelo=null;Situacao=null;AgendadoPor=;SomenteSemVinculo=False;Consultor=null;Tipoagendamento=null;Estado=1,4,3,2;MotivoCancelamento=null',
  'DataInicio', 'DataTermino', true)
ON CONFLICT (id) DO NOTHING;
