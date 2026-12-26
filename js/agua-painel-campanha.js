// ── SIGUC Qualidade da Água — a campanha inteira, rio por rio (pages/agua-campanha.html) ──
// Contas puras: em que situação está cada ponto, a ordem dos pontos no rio e a comparação com a mesma época de outros anos.
// Qual campanha uma data é continua sendo regra do banco (aCampanhaDaData em js/agua-campo.js é a cópia para a tela).

const ACP_MES = { primeira: 3, segunda: 6, terceira: 9, quarta: 12 }
const ACP_MES_NOME = { primeira: 'Março', segunda: 'Junho', terceira: 'Setembro', quarta: 'Dezembro' }
const ACP_JANELA = { primeira: ['02-01', '05-20'], segunda: ['05-21', '07-31'], terceira: ['08-01', '11-15'], quarta: ['11-16', '01-31'] }

function acpCampanha(dia) {
  const k = aCampanhaDaData(dia)
  return { ...k, mes: `${k.ano}-${String(ACP_MES[k.ordem]).padStart(2, '0')}-01`, titulo: `${ACP_MES_NOME[k.ordem]} de ${k.ano}` }
}
// Primeiro e último dia em que uma coleta ainda é desta campanha
function acpJanela(k) {
  const [de, ate] = ACP_JANELA[k.ordem]
  return [`${k.ano}-${de}`, `${k.ordem === 'quarta' ? k.ano + 1 : k.ano}-${ate}`]
}
// As que estão no banco, a de hoje e as duas seguintes, da mais nova para a mais antiga
function acpLista(doBanco, hoje) {
  const m = new Map((doBanco || []).map(c => [c.mes, { ...acpCampanha(c.mes), ...c }]))
  const d = new Date(acpCampanha(hoje).mes + 'T12:00:00')
  for (let i = 0; i < 3; i++, d.setMonth(d.getMonth() + 3)) { const k = acpCampanha(aDiaLocal(d)); if (!m.has(k.mes)) m.set(k.mes, k) }
  return [...m.values()].sort((a, b) => b.mes.localeCompare(a.mes))
}

// Rios com dois pontos ou mais ganham a própria linha; os outros vão juntos. O código da ANA cresce da cabeceira para a foz.
function acpRios(pontos) {
  const rios = new Map()
  for (const p of [...pontos].sort((a, b) => String(a.codigo_ana || '').localeCompare(b.codigo_ana || ''))) {
    const r = p.rio || 'Sem rio cadastrado'
    rios.set(r, [...(rios.get(r) || []), p])
  }
  const linhas = [...rios].filter(([, ps]) => ps.length > 1).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'pt-BR'))
  const soltos = [...rios].filter(([, ps]) => ps.length === 1).flatMap(([, ps]) => ps).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return [...linhas.map(([rio, ps]) => ({ rio, pontos: ps })), ...(soltos.length ? [{ rio: 'Outros rios', pontos: soltos, soltos: true }] : [])]
}

const _acpDias = (de, ate) => Math.round((new Date(ate + 'T12:00:00') - new Date(de + 'T12:00:00')) / 864e5)
const _acpDiasTexto = n => n === 0 ? 'hoje' : n === 1 ? 'há 1 dia' : `há ${n} dias`

// Situação do ponto na campanha: { estado, texto, atraso, coleta, outras }. Duas coletas: vale a que ainda pede trabalho.
function acpPonto(ponto, coletas, camp, hoje) {
  const PEDE = ['aguardando_lab', 'quarentena', 'completo']
  const minhas = coletas.filter(c => c.ponto_id === ponto.id).sort((a, b) => PEDE.indexOf(a.status) - PEDE.indexOf(b.status) || b.data_coleta.localeCompare(a.data_coleta))
  const c = minhas[0]
  if (c) {
    const base = { coleta: c, outras: minhas.length - 1 }
    if (c.status === 'completo') return { ...base, estado: 'completo', texto: c.iqa == null ? 'completa, sem índice' : `IQA ${aguaIqaTexto(c.iqa)} · ${c.iqa_faixa}` }
    if (c.status === 'quarentena') return { ...base, estado: 'conferencia', texto: 'em conferência' }
    const dias = Math.max(0, _acpDias(c.data_coleta, hoje))
    return { ...base, estado: 'laboratorio', texto: `no laboratório ${_acpDiasTexto(dias)}`, atraso: dias > 30 }
  }
  if (camp.pontos_previstos && !camp.pontos_previstos.includes(ponto.id)) return { estado: 'fora', texto: 'não previsto' }
  if (acpJanela(camp)[1] < hoje) return { estado: 'coletar', texto: 'sem coleta' }
  const atraso = camp.data_fim && camp.data_fim < hoje ? _acpDias(camp.data_fim, hoje) : 0
  return { estado: 'coletar', texto: atraso ? `atrasado ${atraso} ${atraso === 1 ? 'dia' : 'dias'}` : 'a coletar', atraso: !!atraso }
}

const ACP_ESTADOS = [['completo', 'completo', 'completos'], ['conferencia', 'em conferência', 'em conferência'], ['laboratorio', 'no laboratório', 'no laboratório'], ['coletar', 'a coletar', 'a coletar']]

// Em que pé está o prazo, em uma frase
function acpPrazo(camp, faltam, hoje) {
  const dia = d => d.split('-').reverse().join('/')
  const [abre, fecha] = acpJanela(camp)
  if (fecha < hoje) return `Campanha encerrada em ${dia(fecha)}.${faltam ? ` ${faltam === 1 ? '1 ponto ficou' : faltam + ' pontos ficaram'} sem coleta.` : ''}`
  if (!camp.data_inicio && !camp.data_fim) return `Sem datas de campo definidas. Coletas até ${dia(fecha)} entram nesta campanha.`
  const datas = `Campo ${camp.data_inicio ? 'de ' + dia(camp.data_inicio) : ''}${camp.data_fim ? ' até ' + dia(camp.data_fim) : ''}`.replace('  ', ' ')
  if (camp.data_inicio && camp.data_inicio > hoje) return `${datas}. Começa em ${_acpDias(hoje, camp.data_inicio)} ${_acpDias(hoje, camp.data_inicio) === 1 ? 'dia' : 'dias'}.`
  if (!camp.data_fim) return `${datas}.`
  const n = _acpDias(hoje, camp.data_fim)
  if (n < 0) return faltam ? `${datas}. Terminou há ${-n} ${n === -1 ? 'dia' : 'dias'}, com ${faltam === 1 ? '1 ponto' : faltam + ' pontos'} por coletar.` : `${datas}. Todos os pontos coletados.`
  return `${datas}. ${n === 0 ? 'Termina hoje.' : `${n === 1 ? 'Falta 1 dia' : `Faltam ${n} dias`}.`}`
}

// Mesma época em outros anos: março com março. { anos: [2026, 2025…], linha(ponto) → { celulas: [coleta|null…], mudou } }
function acpMesmaEpoca(coletas, ano, quantos = 5) {
  const anos = [ano, ...[...new Set(coletas.map(c => c.campanha_ano))].filter(a => a < ano).sort((a, b) => b - a).slice(0, quantos - 1)]
  const de = (ponto, a) => coletas.filter(c => c.ponto_id === ponto.id && c.campanha_ano === a && c.iqa != null).sort((x, y) => y.data_coleta.localeCompare(x.data_coleta))[0] || null
  return { anos, linha: ponto => {
    const celulas = anos.map(a => de(ponto, a)), [atual, antes] = celulas
    return { celulas, mudou: atual && antes ? Number(atual.iqa) - Number(antes.iqa) : null }
  } }
}

if (typeof module !== 'undefined') module.exports = { acpCampanha, acpJanela, acpLista, acpRios, acpPonto, acpPrazo, acpMesmaEpoca }
