// Relatório de pagamento da Campanha em Excel (28/12/2026): os mesmos valores da aba Pagamento, já arredondados em
// centavos (o total é a soma do que está escrito em cada coluna). Só sai com todos os meses da campanha conferidos.
const centavos = (v) => (v == null ? null : Math.round(v * 100) / 100)
const REAL = 'R$ #,##0.00;[Red]-R$ #,##0.00'

// linhas: [{ empresa, setor, cargo, nome, b1, b2, vals: [], semCalc }]; colunas: títulos do Bloco 3.
export async function gerarRelatorioPagamento({ campanha, periodo, empresas, colunas, linhas }) {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Pagamento', { views: [{ state: 'frozen', ySplit: 5 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
  const titulos = ['Empresa', 'Setor', 'Cargo', 'Funcionário', 'Bloco 1 - Corporativo', 'Bloco 2 - Departamental', ...colunas.map((c) => `Bloco 3 - ${c}`), 'Total a pagar']
  const n = titulos.length
  const letra = (i) => ws.getColumn(i).letter

  ws.getCell(1, 1).value = `Relatório de pagamento — ${campanha}`
  ws.getCell(1, 1).font = { bold: true, size: 14 }
  ws.getCell(2, 1).value = `Período: ${periodo}`
  ws.getCell(3, 1).value = `${empresas.join(' · ')} — meses conferidos — gerado em ${new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Campo_Grande' })}`
  ws.getCell(3, 1).font = { size: 9, color: { argb: 'FF64748B' } }

  const cab = ws.getRow(5)
  titulos.forEach((t, i) => {
    const c = cab.getCell(i + 1)
    c.value = t
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } }
    c.alignment = { vertical: 'middle', horizontal: i < 4 ? 'left' : 'right', wrapText: true }
  })
  cab.height = 32

  let r = 5
  const totalPorEmpresa = new Map()
  let geral = 0
  for (const l of linhas) {
    r += 1
    const valores = [l.b1, l.b2, ...l.vals].map(centavos)
    const total = centavos(valores.reduce((a, v) => a + (v || 0), 0))
    const row = ws.getRow(r)
    ;[l.empresa, l.setor, l.cargo, l.nome].forEach((v, i) => { row.getCell(i + 1).value = v })
    valores.forEach((v, i) => { row.getCell(i + 5).value = v })
    row.getCell(n).value = { formula: `SUM(${letra(5)}${r}:${letra(n - 1)}${r})`, result: total }
    row.getCell(n).font = { bold: true }
    totalPorEmpresa.set(l.empresa, centavos((totalPorEmpresa.get(l.empresa) || 0) + total))
    geral = centavos(geral + total)
  }
  const ultima = r
  const linhaTotal = (rotulo, formula, resultado) => {
    r += 1
    const row = ws.getRow(r)
    row.getCell(1).value = rotulo
    row.getCell(n).value = { formula, result: resultado }
    for (let i = 1; i <= n; i += 1) {
      row.getCell(i).font = { bold: true }
      row.getCell(i).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } }
    }
  }
  const T = letra(n)
  if (totalPorEmpresa.size > 1) {
    for (const [emp, v] of totalPorEmpresa) linhaTotal(`Total ${emp}`, `SUMIF($A$6:$A$${ultima},"${emp.replace(/"/g, '""')}",$${T}$6:$${T}$${ultima})`, v)
  }
  linhaTotal('Total geral', `SUM(${T}6:${T}${ultima})`, geral)

  for (let i = 5; i <= n; i += 1) ws.getColumn(i).numFmt = REAL
  ;[34, 20, 32, 38].forEach((w, i) => { ws.getColumn(i + 1).width = w })
  for (let i = 5; i <= n; i += 1) ws.getColumn(i).width = 18
  ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: ultima, column: n } }
  return { wb, geral }
}

export async function baixarRelatorioPagamento(dados) {
  const { wb } = await gerarRelatorioPagamento(dados)
  const url = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${`Pagamento - ${dados.campanha} - ${dados.periodo}${dados.empresas.length === 1 ? ` - ${dados.empresas[0]}` : ''}`.replace(/[\\/:*?"<>|]/g, '-')}.xlsx`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
