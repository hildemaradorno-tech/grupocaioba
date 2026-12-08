// Leitura do CRLV-e (PDF) do Controle de Frota: confere se a placa e o exercício do documento são os do veículo.
//   recusar = o documento lido é claramente outro (placa, exercício ou tipo de documento)
//   ok      = placa e exercício conferem
//   (nenhum dos dois) = não deu para ler com segurança; segue para a conferência manual com aviso
import { extractText, getDocumentProxy } from 'unpdf'

export async function textoDoPdf(buffer) {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer))
    const { text } = await extractText(pdf, { mergePages: true })
    return text || ''
  } catch { return '' }
}

export function analisarCrlv(textoOriginal, placa, exercicio) {
  const texto = String(textoOriginal || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ')
  if (texto.trim().length < 50) return { ok: false } // PDF escaneado (só imagem)
  if (!/LICENCIAMENTO|CRLV/.test(texto)) return { ok: false, recusar: 'O arquivo não parece ser um CRLV-e.' }

  const placas = new Set((texto.match(/\b[A-Z]{3}-?\d[A-Z0-9]\d{2}\b/g) || []).map(p => p.replace('-', '')))
  if (!placas.size) return { ok: false }
  if (!placas.has(placa)) return { ok: false, recusar: `A placa ${placa} não aparece no documento (encontrada: ${[...placas].slice(0, 3).join(', ')}).` }

  // O exercício fica ao lado da placa ou do rótulo. Datas (dd/mm/aaaa) saem antes: o ano da emissão não é o exercício.
  const semDatas = texto.replace(/\d{2}\/\d{2}\/\d{4}/g, ' ')
  const placaRx = `${placa.slice(0, 3)}-?${placa.slice(3)}`
  const achado = semDatas.match(new RegExp(`\\b${placaRx} (20\\d{2})\\b`)) || semDatas.match(/EXERCICIO:? (20\d{2})\b/)
  if (achado) {
    return Number(achado[1]) === exercicio ? { ok: true }
      : { ok: false, recusar: `O documento é do exercício ${achado[1]}, e o esperado é ${exercicio}.` }
  }
  if (!new RegExp(`\\b${exercicio}\\b`).test(semDatas)) return { ok: false, recusar: `O exercício ${exercicio} não aparece no documento.` }
  return { ok: false }
}
