import React, { useEffect, useState } from 'react'
import {
  AlertTriangle, ArrowRightLeft, BookOpen, CalendarCheck, CheckCircle2, ClipboardCheck, Droplet, Eye, FileText, KeyRound,
  LayoutGrid, Mail, MessageSquarePlus, Pencil, Printer, QrCode, RefreshCw, Settings2, Sparkles, Trash2, Warehouse,
} from 'lucide-react'
import { supabase } from '../../services/supabaseClient'
import { definirRegras, regrasAtuais } from './armazenamentoRegras'

// Manual de operação do Controle de Armazenamento de Veículos Novos (15/12/2026): passo a passo da entrada à saída do veículo.
// Livre para todos (regra dos manuais: não entra no grupo de acesso). Os prazos vêm das regras em uso (engrenagem ›
// Regras do armazenamento); sem acesso ao menu, mostra o padrão do BT-096-26. Manter os nomes de botões iguais aos da tela.
const SECOES = [
  { id: 'visao-geral', label: 'Visão geral', icon: BookOpen },
  { id: 'passo-1', label: '1. Entrada do veículo', icon: RefreshCw },
  { id: 'passo-2', label: '2. Conferir o veículo novo', icon: Sparkles },
  { id: 'passo-3', label: '3. QR Code e etiqueta', icon: QrCode },
  { id: 'passo-4', label: '4. Partida semanal', icon: KeyRound },
  { id: 'passo-5', label: '5. Inspeções do cronograma', icon: ClipboardCheck },
  { id: 'passo-6', label: '6. Diesel e óleo do motor', icon: Droplet },
  { id: 'passo-7', label: '7. Observações', icon: MessageSquarePlus },
  { id: 'passo-8', label: '8. Saída do veículo', icon: ArrowRightLeft },
  { id: 'acompanhar', label: 'Acompanhar o pátio', icon: LayoutGrid },
  { id: 'engrenagem', label: 'Engrenagem', icon: Settings2 },
]

function Secao({ id, icon: Icon, titulo, children }) {
  return (
    <section id={id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm scroll-mt-4">
      <h2 className="text-sm font-bold text-[#004080] flex items-center gap-2 mb-3"><Icon className="h-4 w-4" /> {titulo}</h2>
      <div className="space-y-2 text-[13px] text-slate-700 leading-relaxed">{children}</div>
    </section>
  )
}
function Btn({ icon: Icon, children }) {
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-slate-700 text-[11px] font-semibold align-middle">
      {Icon && <Icon className="h-3 w-3" />}{children}
    </span>
  )
}
function Aviso({ children }) {
  return (
    <p className="flex items-start gap-1.5 text-[12px] text-slate-500">
      <AlertTriangle className="h-3.5 w-3.5 text-amber-500 mt-0.5 shrink-0" /><span>{children}</span>
    </p>
  )
}
const Passos = ({ children }) => <ol className="list-decimal pl-5 space-y-1">{children}</ol>

export default function ArmazenamentoManual() {
  const [R, setR] = useState(regrasAtuais())
  useEffect(() => {
    supabase.from('arm_config').select('regras').eq('id', 1).maybeSingle()
      .then(({ data }) => setR(definirRegras(data?.regras))).catch(() => {})
  }, [])
  const acoes = R.acoes.map(a => `${a.nome} (até ${a.dias_prazo} dia(s) depois da data prevista)`)
  const semanas = (id) => R.ciclo.filter(e => e.tipo === id).map(e => e.semana).join(', ')

  return (
    <div className="p-6 max-w-screen-xl">
      <div className="border-b border-slate-200 pb-4 mb-5">
        <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-[#004080]" /> Manual de Operação — Controle de Armazenamento de Veículos Novos
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Passo a passo do que fazer com cada veículo, da entrada no pátio até a saída. Regra: Boletim Técnico DAF BT-096-26 REV. 1.
        </p>
      </div>

      <div className="flex gap-6 items-start">
        <nav className="hidden lg:block w-56 shrink-0 sticky top-4 bg-white border border-slate-200 rounded-2xl p-2 shadow-sm">
          {SECOES.map(({ id, label, icon: Icon }) => (
            <a key={id} href={`#${id}`} onClick={e => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }) }}
              className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-blue-50 hover:text-[#004080] transition-colors">
              <Icon className="h-3.5 w-3.5" /> {label}
            </a>
          ))}
        </nav>

        <div className="flex-1 min-w-0 space-y-5">
          <Secao id="visao-geral" icon={BookOpen} titulo="Visão geral">
            <p>O controle substitui a folha de papel do para-brisa. Cada veículo novo no pátio tem uma <strong>ficha digital</strong> com o cronograma de inspeções, a partida semanal, o diesel e o óleo, as observações e a saída.</p>
            <p>O caminho de todo veículo é sempre o mesmo:</p>
            <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-semibold">
              {['Entrada (Dealer.net)', 'Conferir e Ciente', 'Etiqueta QR', 'Partida toda semana', 'Inspeções do cronograma', 'Diesel / óleo no prazo', 'Saída (venda)'].map((t, i, l) => (
                <React.Fragment key={t}>
                  <span className="px-2 py-1 rounded-full bg-blue-50 text-[#004080] border border-blue-200">{t}</span>
                  {i < l.length - 1 && <span className="text-slate-300">→</span>}
                </React.Fragment>
              ))}
            </div>
            <p>
              Até completar <strong>{R.semanas_patio_inicial} semanas</strong> no pátio, o veículo está no <strong>Pátio inicial</strong>. Depois disso entra em <strong>Armazenamento</strong>, e começa a contar o cronograma de inspeções.
            </p>
          </Secao>

          <Secao id="passo-1" icon={RefreshCw} titulo="Passo 1 — Entrada do veículo">
            <p>Ninguém cadastra veículo à mão. Os veículos entram sozinhos pelo <strong>estoque de veículos do Dealer.net</strong>, pelo arquivo do SharePoint. Entram todos os veículos do estoque, menos os usados.</p>
            <Passos>
              <li>Todo dia às <strong>07:00</strong> o portal lê o estoque e inclui os veículos que ainda não estão no controle.</li>
              <li>Precisa na hora? Clique no botão <Btn icon={RefreshCw}>Atualizar</Btn> (ícone de setas), no alto da tela, antes do <Btn icon={BookOpen}>Manual</Btn> (ícone de livro) e da engrenagem. Antes do botão aparece a data da última atualização, por exemplo "Atualizado em 15/12/2026, 14:44".</li>
              <li>O portal mostra quantos veículos entraram. Os novos já aparecem filtrados.</li>
            </Passos>
            <Aviso>A leitura só acrescenta. Ela nunca tira um veículo do controle, mesmo que ele tenha saído do estoque. Quem dá saída é você (passo 8).</Aviso>
          </Secao>

          <Secao id="passo-2" icon={Sparkles} titulo="Passo 2 — Conferir o veículo novo">
            <p>Veículo que acabou de entrar aparece com o selo <span className="px-1.5 py-0.5 rounded-full bg-[#004080] text-white text-[10px] font-bold">NOVO</span> e no aviso azul do alto da tela. Para cada um:</p>
            <Passos>
              <li>Abra a <Btn icon={FileText}>Ficha Digital</Btn>, clique em <Btn icon={Pencil}>Editar veículo</Btn> e confira a <strong>casa</strong>.</li>
              <li>Preencha as datas da <strong>etiqueta de fluídos da fábrica</strong>: abastecimento do diesel e do óleo do motor. O arquivo do Dealer.net não traz essas datas; sem elas o portal não calcula a troca.</li>
              <li>Se já se sabe que o veículo vai ficar parado, informe o <strong>início da armazenagem</strong>. Em branco, vale a entrada + {R.semanas_patio_inicial} semanas.</li>
              <li>Salve e, de volta na ficha, clique em <Btn icon={CheckCircle2}>Ciente (conferido)</Btn>. O selo NOVO some e fica registrado quem conferiu.</li>
            </Passos>
          </Secao>

          <Secao id="passo-3" icon={QrCode} titulo="Passo 3 — QR Code e etiqueta">
            <Passos>
              <li>Na linha do veículo, clique em <Btn icon={QrCode}>QR Code</Btn> e depois em <Btn icon={Printer}>Imprimir etiqueta</Btn>.</li>
              <li>Cole a etiqueta no para-brisa. Quem está no pátio aponta a câmera do celular e abre a ficha do veículo direto.</li>
              <li>Se precisar da ficha em papel, use <Btn icon={Printer}>Imprimir ficha</Btn> dentro da ficha.</li>
            </Passos>
          </Secao>

          <Secao id="passo-4" icon={KeyRound} titulo="Passo 4 — Partida semanal">
            <p>Todo veículo no pátio deve ser ligado <strong>uma vez por semana</strong> (segunda a domingo), desde a semana em que chegou, mesmo no pátio inicial.</p>
            <Passos>
              <li>Na coluna <strong>Partida semanal</strong>, clique no status pendente, ou abra a ficha e clique em <Btn icon={KeyRound}>Partida semanal</Btn>. As partidas já registradas ficam na aba <strong>Partida semanal</strong> da ficha.</li>
              <li>Informe a data e quem deu a partida, e marque <strong>Funcionou normalmente</strong> ou <strong>Apresentou problema</strong>. Com problema, a observação é obrigatória.</li>
            </Passos>
            <Aviso>Sem partida na semana fica <strong>Pendente</strong>. Se a semana anterior também ficou sem partida, fica <strong>Sem partida há +1 semana</strong> (vermelho).</Aviso>
          </Secao>

          <Secao id="passo-5" icon={ClipboardCheck} titulo="Passo 5 — Inspeções do cronograma">
            <p>Depois de entrar em armazenamento, o veículo segue o cronograma (semanas contadas do início da armazenagem; depois da semana {R.semanas_ciclo} recomeça):</p>
            <ul className="list-disc pl-5 space-y-0.5">
              {R.acoes.map(a => <li key={a.id}><strong>{a.nome}</strong>: semana(s) {semanas(a.id) || '—'}; prazo de {a.dias_prazo} dia(s) depois da data prevista.</li>)}
            </ul>
            <p>Na lista, as colunas <strong>Situação no pátio</strong> e <strong>Próxima ação</strong> mostram onde o veículo está no cronograma (detalhes em "Acompanhar o pátio"). Para registrar:</p>
            <Passos>
              <li>Faça a inspeção com a O.S. aberta e o checklist digital no <strong>RMI DAF</strong>.</li>
              <li>Abra a ficha e clique em <Btn icon={ClipboardCheck}>Registrar inspeção & OS</Btn>.</li>
              <li>Escolha a etapa do cronograma e preencha data, <strong>nº da O.S.</strong>, hodômetro, técnico, checklist RMI e o resultado.</li>
              <li>Se trocou diesel ou óleo na mesma O.S., marque na própria inspeção (passo 6).</li>
              <li>Resultado diferente de OK: descreva na observação a situação encontrada e a ação corretiva.</li>
            </Passos>
            <Aviso>Etapa sem registro fica em <strong>Ação esta semana</strong> até o prazo da ação; depois vira <strong>Inspeção atrasada</strong> e o veículo fica com <strong>Pendência</strong> na lista até ser regularizado. Etapas que passaram sem registro aparecem como <strong>Não realizada</strong> na aba <strong>Inspeções / serviços de armazenagem</strong> da ficha.</Aviso>
          </Secao>

          <Secao id="passo-6" icon={Droplet} titulo="Passo 6 — Diesel e óleo do motor">
            <p>Com <strong>{R.meses_fluido} meses ou mais</strong> do último abastecimento (etiqueta da fábrica ou última troca registrada), a troca é obrigatória. O portal avisa {R.dias_aviso_fluido} dias antes.</p>
            <ul className="list-disc pl-5 space-y-0.5">
              <li><strong>Diesel:</strong> esvaziar o tanque, limpar se necessário e abastecer com pelo menos 20 L + 0,5% de <strong>Actioil A550</strong> (PN 0917322 0,5 L · 0917323 1 L · 0917324 5 L).</li>
              <li><strong>Óleo do motor:</strong> drenar, trocar o elemento do filtro e abastecer conforme especificação.</li>
            </ul>
            <p>Registre a troca em <Btn icon={ClipboardCheck}>Registrar inspeção & OS</Btn>, marcando <strong>Diesel trocado</strong> (litros e Actioil) e/ou <strong>Óleo do motor trocado</strong>. A contagem dos {R.meses_fluido} meses recomeça da data da inspeção.</p>
            <Aviso>Anote também a data na etiqueta de fluídos do veículo e no checklist do RMI (BT itens 6.3 e 8.3).</Aviso>
          </Secao>

          <Secao id="passo-7" icon={MessageSquarePlus} titulo="Passo 7 — Observações e ocorrências">
            <p>Qualquer ocorrência com o veículo (avaria, serviço feito, informação para a venda) vai em <strong>Observações / ocorrências</strong>, na ficha: escreva e clique em <Btn icon={MessageSquarePlus}>incluir</Btn>. Fica registrado quem escreveu e quando.</p>
          </Secao>

          <Secao id="passo-8" icon={ArrowRightLeft} titulo="Passo 8 — Saída do veículo">
            <p>Quando o veículo é vendido, dê a saída para ele parar de pedir inspeção e partida. Transferência entre casas não precisa de lançamento aqui: ela já vem pelo estoque do Dealer.net.</p>
            <Passos>
              <li>Abra a <Btn icon={FileText}>Ficha Digital</Btn> e clique em <Btn icon={ArrowRightLeft}>Saída (venda)</Btn>.</li>
              <li>Informe a <strong>data</strong> da venda e o <strong>cliente</strong>, e clique em <strong>Confirmar</strong>. O veículo sai da lista do pátio, e o histórico fica guardado.</li>
            </Passos>
            <Aviso>Saída por engano ou veículo que voltou? Na ficha, o mesmo botão vira <strong>Voltar ao pátio</strong>: o cronograma continua de onde parou. O <Btn icon={Trash2}>Excluir</Btn>, dentro da ficha, é só para veículo que não deveria estar no controle, porque apaga o histórico, e ele não volta numa nova leitura do estoque. Antes de apagar, o portal pede confirmação; confirmado, não tem como desfazer.</Aviso>
          </Secao>

          <Secao id="acompanhar" icon={LayoutGrid} titulo="Acompanhar o pátio">
            <ul className="list-disc pl-5 space-y-0.5">
              <li><strong>Cartões do alto</strong>: Total no pátio, Armazenamento, Ação esta semana, Inspeção atrasada, Fluidos críticos e Partida semanal. Clique num cartão para filtrar a lista.</li>
              <li><strong>Empresas</strong>: no alto, abaixo do Atualizar, o seletor <strong>Todas as empresas</strong> mostra as Caiobá Trucks liberadas para você. Marque uma, várias, ou nenhuma (todas).</li>
              <li><strong>Situação e busca</strong>: escolha a situação (inclusive "Novos do Dealer.net a conferir" e "Vendidos (saída)") e busque por chassi, modelo, NF ou cliente.</li>
              <li><strong>Lista</strong>: Empresa, Chassi, Modelo, Entrada NF, Tempo em pátio, Situação no pátio, Próxima ação, Diesel / óleo, Partida semanal e Ações (<Btn icon={QrCode}>QR Code</Btn> e <Btn icon={FileText}>Ficha Digital</Btn>).</li>
              <li><strong>Situação no pátio</strong> e <strong>Próxima ação</strong>:
                <ul className="list-disc pl-5">
                  <li>Menos de {R.semanas_patio_inicial} semanas: <strong>Pátio inicial</strong>; a próxima ação é a {R.acoes.find(a => a.id === 'entrada')?.nome || 'entrada'}, com "Armazenamento a partir de dd/mm".</li>
                  <li>Etapa atrasada sem registro: <strong>Pendência</strong> e, na próxima ação, <strong>Regularizar ficha digital</strong>. Abra a Ficha Digital e registre as inspeções que faltam.</li>
                  <li>Tudo em dia: a etapa do cronograma em que o veículo está, com "✔ Realizada em dd/mm" ou "Pendente — prevista dd/mm", e a próxima etapa com a data prevista.</li>
                </ul>
              </li>
              <li><strong>E-mail diário</strong>: quem está cadastrado no alerta recebe as inspeções da semana e atrasadas, diesel/óleo a vencer e vencidos, e os veículos novos.</li>
              <li><Btn icon={Eye}>Ficha Digital</Btn>: todo o veículo num lugar só. No topo, os dados, a próxima ação e os avisos de diesel/óleo; nas abas, <strong>Inspeções / serviços de armazenagem</strong> e <strong>Partida semanal</strong>; embaixo, observações e saídas. No rodapé: Editar veículo, QR Code, Imprimir ficha, Ciente, Partida semanal, Registrar inspeção & OS, Excluir, Saída (venda) e Fechar.</li>
            </ul>
          </Secao>

          <Secao id="engrenagem" icon={Settings2} titulo="Engrenagem (quem configura)">
            <ul className="list-disc pl-5 space-y-0.5">
              <li><Btn icon={Mail}>Alerta por e-mail</Btn>: liga o e-mail diário, escolhe quem recebe e o horário.</li>
              <li><Btn icon={Settings2}>Regras do armazenamento</Btn>: semanas até o armazenamento, ações e prazos, cronograma de semanas, meses do diesel/óleo e dias de aviso. "Voltar ao padrão do BT-096-26" restaura tudo.</li>
            </ul>
            <p className="text-[12px] text-slate-500 flex items-center gap-1.5"><CalendarCheck className="h-3.5 w-3.5" /> Regras em uso: {R.semanas_patio_inicial} semanas até o armazenamento; ações: {acoes.join('; ')}; troca de diesel/óleo com {R.meses_fluido} meses, aviso {R.dias_aviso_fluido} dias antes.</p>
            <p className="text-[12px] text-slate-500">Cada botão é liberado por usuário no <strong>Grupo de Acessos</strong> (Atualizar, Editar veículo e Ciente, Excluir, Inspeção, Partida semanal, Observações, Saída, Alerta por e-mail e Regras). Botão que não aparece para você não foi liberado no seu grupo. Ficha, QR Code, impressão e este manual são livres para quem acessa o menu.</p>
            <p className="text-[12px] text-slate-500 flex items-center gap-1.5"><Warehouse className="h-3.5 w-3.5" /> O controle complementa, não substitui, o checklist digital do RMI.</p>
          </Secao>
        </div>
      </div>
    </div>
  )
}
