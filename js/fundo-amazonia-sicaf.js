// ── SIGUC-AC · Fundo Amazônia — leitura do relatório do SICAF ─────────
// "Pagamentos de Empenhos" (ARFirl38m) em PDF com texto. Lido no próprio
// navegador; o arquivo não é enviado a lugar nenhum.
//
// Regra de ouro: só devolve resultado se a soma lida bater com os totais
// impressos no relatório (bruto, anulações, líquido e quantidade). Leitura
// parcial nunca passa calada — lança erro. O banco confere de novo.

const _FAM_NOTA = /^\d{10}\/\d{4}$/
const _FAM_DATA = /^\d{2}\/\d{2}\/\d{4}$/
const _famIso = d => d.split('/').reverse().join('-')
const _famValor = s => Math.round(Number(s.replace(/\./g, '').replace(',', '.')) * 100)   // centavos

// Páginas do pdf.js → linhas, cada uma com os trechos da esquerda p/ a direita.
function famLinhas(itens) {
  const linhas = []
  for (const it of itens) {
    const s = it.str.trim()
    if (!s) continue
    const x = it.transform[4], y = it.transform[5]
    let l = linhas.find(k => Math.abs(k.y - y) < 2)
    if (!l) linhas.push(l = { y, t: [] })
    l.t.push({ x, s })
  }
  return linhas.sort((a, b) => b.y - a.y).map(l => l.t.sort((a, b) => a.x - b.x).map(t => t.s).join(' ').replace(/\s+/g, ' '))
}

// Item citado no histórico do empenho: "LINHA 13.2", "LINHA3.1".
function famItemNoHistorico(h) {
  const m = /LINHA\s*(\d{1,2}\.\d{1,2})/i.exec(h || '')
  return m ? m[1] : null
}

function famLerSicaf(linhas) {
  const tudo = linhas.join('\n')
  const filtro = /Exerc[ií]cio:\s*(\d{4}).*?Per[ií]odo:\s*\d{2}\/\d{2}\/\d{4}\s*a\s*(\d{2}\/\d{2}\/\d{4}).*?Fonte:\s*(\d{8})\s*a\s*(\d{8})/s.exec(tudo)
  if (!filtro) throw new Error('Este PDF não parece ser o relatório "Pagamentos de Empenhos" do SICAF.')
  if (filtro[3] !== filtro[4]) throw new Error('O relatório mistura mais de uma fonte. Emita um por fonte.')
  const exercicio = Number(filtro[1])
  const pag = new Map()
  let atual = null, emHistorico = false, anulado = 0, nAnul = 0
  for (const l of linhas) {
    const p = l.split(' ')
    const iNota = p.findIndex(s => _FAM_NOTA.test(s))
    // Pagamento: emissão, baixa (ou "/ /"), nota, credor, data do empenho, empenho, programa, despesa, fonte, valor
    if (_FAM_DATA.test(p[0]) && iNota > 0) {
      const m = /^(.+?) (\d{2}\/\d{2}\/\d{4}) (\d{10}\/\d{4}) ([\d.]+) (\d{10}) (\d{8}) ([\d.]+,\d{2})$/.exec(p.slice(iNota + 1).join(' '))
      if (!m) throw new Error(`Não consegui ler a linha da nota ${p[iNota]}.`)
      if (pag.has(p[iNota])) throw new Error(`A nota ${p[iNota]} aparece duas vezes no relatório.`)
      atual = { nota: p[iNota], data: _famIso(p[0]), credor: m[1], empenho: m[3], programa: m[4], despesa: m[5], fonte: m[6], cent: _famValor(m[7]), centAnulado: 0, historico: '' }
      pag.set(atual.nota, atual)
      emHistorico = false
      continue
    }
    // Anulação: data, nº da anulação, nota (sem o ano), data do pagamento, -valor
    const an = /^\d{2}\/\d{2}\/\d{4} \d{10} (?:.* )?(\d{10}) \d{2}\/\d{2}\/\d{4} -([\d.]+,\d{2})$/.exec(l)
    if (an) {
      const alvo = pag.get(`${an[1]}/${exercicio}`)
      if (!alvo) throw new Error(`Anulação de uma nota que não está no relatório (${an[1]}).`)
      const c = _famValor(an[2])
      alvo.centAnulado += c; anulado += c; nAnul++
      continue
    }
    if (/^Nota de Empenho:/.test(l)) { emHistorico = true; if (atual) atual.historico = l.replace(/^Nota de Empenho:\s*/, ''); continue }
    if (/^(\*|M[óo]dulo:|SICAF|Qtde|Anula|Anul\.|Emis)/.test(l)) { emHistorico = false; continue }
    if (emHistorico && atual) atual.historico += ' ' + l
  }
  const lista = [...pag.values()]
  const bruto = lista.reduce((s, x) => s + x.cent, 0)
  const num = (re, nome) => { const m = [...tudo.matchAll(re)].pop(); if (!m) throw new Error(`O relatório está sem ${nome}. Confira se o PDF está completo.`); return m[1] }
  const esperado = {
    n: Number(num(/Qtde Pagamentos:\s*(\d+)/g, 'a quantidade de pagamentos')),
    bruto: _famValor(num(/Total dos Pagamentos:\s*([\d.]+,\d{2})/g, 'o total dos pagamentos')),
    nAnul: Number(num(/Qtde Anula[çc][õo]es:\s*(\d+)/g, 'a quantidade de anulações')),
    liquido: _famValor(num(/Total L[ií]quido\s+(-?[\d.]+,\d{2})/g, 'o total líquido')),
  }
  if (lista.length !== esperado.n || nAnul !== esperado.nAnul || bruto !== esperado.bruto || bruto - anulado !== esperado.liquido) {
    throw new Error(`A leitura não fechou com os totais do relatório: li ${lista.length} de ${esperado.n} pagamentos. Nada foi importado.`)
  }
  if (lista.some(x => x.fonte !== filtro[3])) throw new Error('Há pagamento de outra fonte dentro do relatório.')
  return {
    exercicio, fonte: filtro[3], periodo_fim: _famIso(filtro[2]), total_liquido: (bruto - anulado) / 100,
    pagamentos: lista.map(({ cent, centAnulado, ...x }) => ({ ...x, valor: cent / 100, valor_anulado: centAnulado / 100, item: famItemNoHistorico(x.historico) })),
  }
}

async function famLerSicafPdf(arquivo) {
  const pdfjs = await import('/js/vendor/pdfjs/pdf.min.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = '/js/vendor/pdfjs/pdf.worker.min.mjs'
  const doc = await pdfjs.getDocument({ data: await arquivo.arrayBuffer() }).promise
  const linhas = []
  for (let n = 1; n <= doc.numPages; n++) linhas.push(...famLinhas((await (await doc.getPage(n)).getTextContent()).items))
  await doc.destroy()
  return { ...famLerSicaf(linhas), arquivo: arquivo.name }
}
