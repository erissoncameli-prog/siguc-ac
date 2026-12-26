// ── SIGUC-AC · ASL Fase 2 — leitura da planilha e contas (prefixo asl) ───
// Usado por pages/asl.html. Nada de tela aqui. Banco: migration 413.
// REPOSITÓRIO PÚBLICO: nenhum valor, fornecedor ou nome real neste arquivo.

const ASL_FAIXAS = [
  ['realizado', 'Realizado'], ['contratado', 'Contratado, a pagar'], ['compra', 'Em processo de compra'],
  ['sem', 'Sem compra registrada'], ['parado', 'Parado ou preso a outra'],
]
const ASL_DOCS = [['TDR', 14], ['ET', 16], ['RAR', 17], ['PC', 18], ['RPAD', 19]]

const _aslNum = v => (typeof v === 'number' && isFinite(v) ? v : 0)
const _aslTxt = v => (v == null || v instanceof Date ? '' : String(v).trim())
const _aslDia = v => (v instanceof Date ? v.toISOString().slice(0, 10)
  : typeof v === 'number' ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : '')

// Célula do ExcelJS (fórmula, texto formatado, link) → número, texto ou data.
function _aslCelula(v) {
  if (v == null || typeof v !== 'object' || v instanceof Date) return v ?? null
  if (v.richText) return v.richText.map(t => t.text).join('')
  if ('result' in v || 'formula' in v || 'sharedFormula' in v) return _aslCelula(v.result)
  if ('text' in v) return _aslCelula(v.text)
  return null
}

// ArrayBuffer do .xlsx → [linhas da 1ª aba, linhas da 2ª], cada linha um array a partir da coluna A.
async function aslAbas(ExcelJS, dados) {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(dados)
  return [0, 1].map(n => {
    const linhas = []
    wb.worksheets[n]?.eachRow(r => linhas.push(Array.from(r.values).slice(1).map(_aslCelula)))
    return linhas
  })
}

// Exportação do Monday (POA 3 - Execução): só as demandas da SEMA Acre (código SEMAAC).
function aslLer([execucao, comentarios]) {
  const demandas = []
  let atual = null
  for (const l of execucao) {
    const a = _aslTxt(l[0])
    if (/^DE-/.test(a)) {
      const m = a.match(/SEMAAC-\d{4}-(\d{4})/)
      atual = null
      if (!m) continue
      atual = { c: m[1], nome: _aslTxt(l[5]), atividade: _aslTxt(l[2]), planejado: _aslNum(l[6]), realizado: _aslNum(l[7]), linha: _aslTxt(l[9]),
        inicio: _aslDia(l[10]), fim: _aslDia(l[11]), situacao: _aslTxt(l[12]), docs: ASL_DOCS.map(([d, col]) => [d, _aslTxt(l[col])]), espera: '', itens: [] }
      demandas.push(atual)
    } else if (a) {
      if (a !== 'Subitems') atual = null
    } else if (atual && _aslTxt(l[1])) {
      atual.itens.push({ n: _aslTxt(l[1]), metodo: _aslTxt(l[5]), situacao: _aslTxt(l[7]), fornecedor: _aslTxt(l[8]), planejado: _aslNum(l[10]), realizado: _aslNum(l[11]) })
    }
  }
  if (!demandas.length) throw new Error('Não encontrei demandas da SEMA Acre (códigos SEMAAC) nesta planilha.')
  // A dependência entre demandas só aparece nos comentários da segunda aba.
  for (const l of comentarios) {
    const de = _aslTxt(l[1]).match(/^DE-.*SEMAAC-\d{4}-(\d{4})/), por = _aslTxt(l[6]).match(/condicionada à demanda \S*SEMAAC-\d{4}-(\d{4})/i)
    const d = de && por && demandas.find(x => x.c === de[1])
    if (d) d.espera = por[1]
  }
  return demandas
}

// Reparte o planejado de cada demanda nas cinco faixas: a soma das faixas é sempre o planejado.
// Não somar o planejado dos subitens: o termo de referência e os produtos dele repetem o mesmo valor.
function aslCalcular(demandas) {
  const segura = new Set(demandas.map(d => d.espera).filter(Boolean)), contratos = []
  const lista = demandas.map(d => {
    const saldo = d.planejado - d.realizado, f = { realizado: d.realizado, contratado: 0, compra: 0, sem: 0, parado: 0 }
    for (const i of d.itens) {
      if (i.situacao === 'Contrato') {
        const produtos = d.itens.filter(p => p.metodo === 'PRODUTO' && p.fornecedor === i.fornecedor).sort((a, b) => a.n.localeCompare(b.n))
        const pago = produtos.reduce((s, p) => s + p.realizado, 0)
        contratos.push({ c: d.c, fornecedor: i.fornecedor, valor: i.planejado, pago, produtos })
        f.contratado += i.planejado - pago
      }
      if (i.situacao === 'Processos de Aquisições') f.compra += i.planejado
    }
    f[d.situacao === 'Parada' || d.espera || segura.has(d.c) ? 'parado' : 'sem'] = saldo - f.contratado - f.compra
    return { ...d, saldo, f }
  })
  const total = { planejado: 0, saldo: 0, realizado: 0, contratado: 0, compra: 0, sem: 0, parado: 0 }
  for (const d of lista) { total.planejado += d.planejado; total.saldo += d.saldo; for (const k in d.f) total[k] += d.f[k] }
  const cadeias = [...segura].map(c => ({ raiz: lista.find(d => d.c === c), presas: lista.filter(d => d.espera === c) })).filter(x => x.raiz)
  return { lista, total, contratos, cadeias }
}

// ── Formatos ─────────────────────────────────────────────────
const _aslNf = (v, d = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })
const aslCheio = v => `${v < 0 ? '−' : ''}R$ ${_aslNf(Math.abs(v), 2)}`
function aslCurto(v) {
  const a = Math.abs(v)
  return `${v < 0 ? '−' : ''}R$ ${a >= 999500 ? `${_aslNf(a / 1e6, 2)} mi` : a >= 1e3 ? `${_aslNf(a / 1e3, a < 1e4 ? 1 : 0)} mil` : _aslNf(a)}`
}
const aslPct = (v, total) => `${_aslNf(total ? 100 * v / total : 0, 1)}%`
const aslData = s => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '')
const aslHoje = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10)   // hora do Acre
const aslTitulo = s => s.toLowerCase().replace(/\s+/g, ' ').replace(/(^|\s)(?!(?:d[aeo]s?|e)\s)\S/g, c => c.toUpperCase())
// Nome do subitem sem o código repetido da demanda.
const aslItemNome = n => n.replace(/^\+\s*/, '').replace(/[-_](DE[-_])?ASL2[-_]POA3[-_]SEMAAC[-_]\d{4}[-_]\d{4}_?/, ' ').replace(/_/g, ' ')

function aslManchete(t) {
  const dez = t.saldo > 0 ? Math.round(10 * (t.sem + t.parado) / t.saldo) : 0
  return dez > 0 && dez <= 10 ? `De cada R$\u00a010 que ainda faltam executar, R$\u00a0${dez} não têm contrato nem compra registrada`
    : `Faltam executar ${aslCurto(t.saldo)} de ${aslCurto(t.planejado)}`
}
