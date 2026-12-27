// Demandas ao IMAC — regras da tela (puras, sem DOM nem banco). Migration 388.
// Quem decide é o banco (imac_demanda_acao); aqui só rótulo, prazo, grupo da lista e
// o "próximo passo" que a tela oferece. Mudou a regra no banco ⇒ ajustar aqui junto.

const IMD_ASSUNTOS = {
  car:         { rotulo: 'CAR', icone: 'map' },
  alertas:     { rotulo: 'Alertas', icone: 'flame' },
  ocorrencias: { rotulo: 'Ocorrências', icone: 'alert-triangle' },
  embargos:    { rotulo: 'Embargos', icone: 'shield' },
  projetos:    { rotulo: 'Projetos de análise', icone: 'layers' },
  outro:       { rotulo: 'Outros', icone: 'file-text' },
}

// Tipo de documento → assuntos em que ele faz sentido (o primeiro é o sugerido).
const IMD_TIPOS = {
  cancelamento_car:           { rotulo: 'Pedido de cancelamento de CAR', assuntos: ['car'] },
  retificacao_car:            { rotulo: 'Pedido de retificação de CAR', assuntos: ['car'] },
  comunicacao_irregularidade: { rotulo: 'Comunicação de irregularidade', assuntos: ['alertas', 'ocorrencias', 'embargos', 'car', 'outro'] },
  pedido_informacao:          { rotulo: 'Pedido de informação', assuntos: ['car', 'alertas', 'ocorrencias', 'embargos', 'projetos', 'outro'] },
  parecer_tecnico:            { rotulo: 'Parecer técnico', assuntos: ['car', 'alertas', 'ocorrencias', 'embargos', 'projetos', 'outro'] },
  notificacao_declarante:     { rotulo: 'Notificação ao declarante', assuntos: ['car'] },
  oficio:                     { rotulo: 'Ofício', assuntos: ['car', 'alertas', 'ocorrencias', 'embargos', 'projetos', 'outro'] },
  memorando:                  { rotulo: 'Memorando', assuntos: ['car', 'alertas', 'ocorrencias', 'embargos', 'projetos', 'outro'] },
  outro:                      { rotulo: 'Outro documento', assuntos: ['car', 'alertas', 'ocorrencias', 'embargos', 'projetos', 'outro'] },
}

const IMD_SITUACAO = {
  rascunho:       { rotulo: 'Não enviada', nivel: 'neutro' },
  enviado:        { rotulo: 'Aguardando o IMAC', nivel: 'neutro' },
  em_analise:     { rotulo: 'Em análise no IMAC', nivel: 'neutro' },
  respondido:     { rotulo: 'Respondida', nivel: 'info' },
  conferir_sicar: { rotulo: 'Mudou no SICAR', nivel: 'alerta' },
  atendido_sicar: { rotulo: 'Atendida no SICAR', nivel: 'feito' },
  concluido:      { rotulo: 'Concluída', nivel: 'feito' },
  arquivado:      { rotulo: 'Arquivada', nivel: 'neutro' },
}

// Grupos da lista, na ordem do que é mais urgente. O grupo de cada demanda sai do próximo passo dela
// (imdPasso), nunca de uma segunda regra.
const IMD_PASSOS = {
  cobrar:     { rotulo: 'Cobrar o IMAC',     curto: 'Cobrar',     dica: 'Prazo vencido' },
  conferir:   { rotulo: 'Conferir no SICAR', curto: 'Conferir',   dica: 'O CAR mudou no SICAR' },
  concluir:   { rotulo: 'Concluir',          curto: 'Concluir',   dica: 'Respondidas ou já atendidas' },
  enviar:     { rotulo: 'Enviar ao IMAC',    curto: 'Enviar',     dica: 'Prontas, ainda não enviadas' },
  aguardar:   { rotulo: 'Aguardando o IMAC', curto: 'Aguardando', dica: 'Prazo mais perto primeiro' },
  encerradas: { rotulo: 'Concluídas',        curto: 'Concluídas', dica: '' },
}
const IMD_PASSO_DA_ACAO = { reiterar: 'cobrar', confirmar_sicar: 'conferir', concluir: 'concluir', enviar: 'enviar', responder: 'aguardar' }

const IMD_RESULTADOS = {
  deferido: 'Deferido', deferido_parcial: 'Deferido em parte', indeferido: 'Indeferido',
  pede_complemento: 'Pede complemento', informativo: 'Resposta informativa',
}

const IMD_SICAR = { AT: 'Ativo', PE: 'Pendente', CA: 'Cancelado', SU: 'Suspenso' }

const IMD_RE_CAR = /^AC-\d{7}-[0-9A-F]{32}$/

function imdSicarRotulo(s) { return s ? (IMD_SICAR[s] || s) : '—' }

function imdHoje() {
  // Data do Acre (UTC−5 fixo) em AAAA-MM-DD
  return new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10)
}

function imdDiasEntre(a, b) {
  return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5)
}

function imdDataBR(iso) {
  if (!iso) return '—'
  const s = String(iso).slice(0, 10).split('-')
  return s.length === 3 ? `${s[2]}/${s[1]}/${s[0]}` : String(iso)
}

// Prazo: só conta para quem aguarda o IMAC. nivel = vencido | breve (≤ 5 dias) | ok
function imdPrazo(d, hoje = imdHoje()) {
  if (!['enviado', 'em_analise'].includes(d.situacao) || !d.prazo_em) return null
  const dias = imdDiasEntre(hoje, String(d.prazo_em).slice(0, 10))
  if (dias < 0) return { dias, nivel: 'vencido', texto: `Vencido há ${-dias} dia${dias === -1 ? '' : 's'}` }
  if (dias === 0) return { dias, nivel: 'breve', texto: 'Vence hoje' }
  if (dias <= 5) return { dias, nivel: 'breve', texto: `Vence em ${dias} dia${dias === 1 ? '' : 's'}` }
  return { dias, nivel: 'ok', texto: `Vence em ${dias} dias` }
}

// O que o gestor faz agora com esta demanda (null = nada a fazer).
function imdProximoPasso(d, hoje = imdHoje()) {
  const p = imdPrazo(d, hoje)
  switch (d.situacao) {
    case 'rascunho':
      return { acao: 'enviar', rotulo: 'Registrar envio', texto: 'Envie o documento ao IMAC e registre aqui o nº do ofício ou do processo SEI. O prazo começa a contar no envio.' }
    case 'enviado':
    case 'em_analise':
      if (p && p.nivel === 'vencido') {
        return { acao: 'reiterar', rotulo: 'Registrar cobrança', texto: `O IMAC não respondeu no prazo (venceu em ${imdDataBR(d.prazo_em)}). Cobre por ofício e registre aqui — ou registre a resposta, se ela chegou.`, urgente: true }
      }
      return { acao: 'responder', rotulo: 'Registrar resposta', texto: `Aguardando o IMAC até ${imdDataBR(d.prazo_em)}. Quando a resposta chegar, registre o resultado.` }
    case 'conferir_sicar':
      return { acao: 'confirmar_sicar', rotulo: 'Conferir mudança no SICAR', texto: 'O SICAR mudou um CAR ligado a esta demanda. Veja os itens abaixo e diga se a mudança atende o pedido.' }
    case 'atendido_sicar':
      return { acao: 'concluir', rotulo: 'Concluir', texto: 'O SICAR mostra o cancelamento pedido, mesmo sem resposta oficial do IMAC. Conclua — ou aguarde o ofício de resposta e registre-o.' }
    case 'respondido':
      if (d.resposta_resultado === 'pede_complemento') {
        return { acao: 'enviar', rotulo: 'Enviar complemento', texto: 'O IMAC pediu complemento. Envie e registre o novo ofício; o prazo recomeça.' }
      }
      return { acao: 'concluir', rotulo: 'Concluir', texto: 'A resposta do IMAC já está registrada. Conclua a demanda.' }
    default:
      return null
  }
}

function imdPasso(d, hoje = imdHoje()) {
  const p = imdProximoPasso(d, hoje)
  return p ? IMD_PASSO_DA_ACAO[p.acao] : 'encerradas'
}

// Situação em poucas palavras (lista e detalhe): o prazo quando há um correndo, senão a situação.
function imdSituacaoCurta(d, hoje = imdHoje()) {
  const p = imdPrazo(d, hoje)
  if (p) return { texto: p.texto, nivel: { vencido: 'erro', breve: 'alerta', ok: 'neutro' }[p.nivel] }
  if (d.situacao === 'respondido' && d.resposta_resultado === 'pede_complemento') return { texto: 'Pede complemento', nivel: 'alerta' }
  const s = IMD_SITUACAO[d.situacao] || { rotulo: d.situacao, nivel: 'neutro' }
  return { texto: s.rotulo, nivel: s.nivel }
}

// Ações secundárias oferecidas na ficha (o banco recusa o que não couber).
function imdOutrasAcoes(d) {
  const a = []
  const s = d.situacao
  if (['enviado', 'em_analise'].includes(s)) a.push('responder', 'reiterar')
  if (s === 'enviado') a.push('em_analise')
  if (['conferir_sicar', 'atendido_sicar'].includes(s)) a.push('responder')
  if (s === 'conferir_sicar') a.push('descartar_sicar', 'concluir')
  if (!['concluido', 'arquivado'].includes(s)) a.push('editar', 'arquivar')
  if (['concluido', 'arquivado'].includes(s)) a.push('reabrir')
  a.push('nota')
  const prox = imdProximoPasso(d)
  return [...new Set(a)].filter(x => !prox || x !== prox.acao)
}

const IMD_ACAO_ROTULO = {
  enviar: 'Registrar envio', em_analise: 'IMAC abriu processo', reiterar: 'Registrar cobrança',
  responder: 'Registrar resposta', concluir: 'Concluir', confirmar_sicar: 'Mudança no SICAR atende',
  descartar_sicar: 'Mudança no SICAR não atende', arquivar: 'Arquivar', reabrir: 'Reabrir',
  nota: 'Anotar ou anexar', editar: 'Editar dados', sei: 'Registro no SEI',
}

// ── Registro no SEI (migration 393) ─────────────────────────────────
// Mesma conferência do banco (imac_demanda_sei); aqui só para avisar antes de enviar.
// O formato do processo muda de uma instalação do SEI para outra: só algarismos, ponto, barra e hífen,
// terminando em /AAAA-DV. O documento é o "número SEI": só algarismos.
function imdSeiNormProcesso(s) { return String(s || '').replace(/\s/g, '') }
function imdSeiNormDocumento(s) { return String(s || '').replace(/[\s.]/g, '') }
function imdSeiProcessoOk(s) { const v = imdSeiNormProcesso(s); return !v || /^[0-9][0-9./-]{6,28}\/[0-9]{4}-[0-9]{2}$/.test(v) }
function imdSeiDocumentoOk(s) { const v = imdSeiNormDocumento(s); return !v || /^[0-9]{5,12}$/.test(v) }
// Demanda aberta ainda sem o processo no SEI — o que o filtro "Sem registro no SEI" mostra.
function imdSemSei(d) { return !['concluido', 'arquivado'].includes(d.situacao) && !d.sei_processo }

function imdNorm(s) {
  return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

// Concluída ou arquivada há mais de 30 dias: só aparece quando a pessoa pede todas.
function imdAntiga(d, hoje = imdHoje()) {
  if (!['concluido', 'arquivado'].includes(d.situacao)) return false
  const ref = String(d.concluido_em || d.atualizado_em || '').slice(0, 10)
  return !!ref && imdDiasEntre(ref, hoje) > 30
}

// filtro = { passo, assunto, uc, busca, minhas, eu, semSei, todasConcluidas }
function imdFiltrar(lista, f = {}, hoje = imdHoje()) {
  const q = imdNorm(f.busca).trim()
  return lista.filter(d => {
    if (!f.todasConcluidas && imdAntiga(d, hoje)) return false
    if (f.passo && imdPasso(d, hoje) !== f.passo) return false
    if (f.assunto && d.assunto !== f.assunto) return false
    if (f.uc && d.uc_id !== f.uc) return false
    if (f.minhas && d.responsavel_id !== f.eu) return false
    if (f.semSei && !imdSemSei(d)) return false
    if (q) {
      const alvo = imdNorm([d.protocolo, d.titulo, d.uc_nome, d.numero_oficio, d.numero_processo, d.sei_processo, d.sei_documento, d.responsavel_nome,
        ...(d.vinculos || []).map(v => v.ref + ' ' + (v.rotulo || ''))].join(' '))
      if (!alvo.includes(q)) return false
    }
    return true
  })
}

// Opções de cada filtro com a contagem DENTRO dos outros filtros. Opção que não traz nada some, menos a escolhida.
function imdFacetas(lista, f = {}, hoje = imdHoje()) {
  const contar = (campo, chave) => {
    const n = new Map()
    for (const d of imdFiltrar(lista, { ...f, [campo]: '' }, hoje)) { const k = chave(d); if (k) n.set(k, (n.get(k) || 0) + 1) }
    if (f[campo] && !n.has(f[campo])) n.set(f[campo], 0)
    return n
  }
  const passo = contar('passo', d => imdPasso(d, hoje)), assunto = contar('assunto', d => d.assunto), uc = contar('uc', d => d.uc_id)
  const nomes = new Map(lista.filter(d => d.uc_id).map(d => [d.uc_id, d.uc_nome || 'UC']))
  const fixas = (mapa, defs) => Object.keys(defs).filter(k => mapa.has(k)).map(k => ({ id: k, rotulo: defs[k].rotulo, curto: defs[k].curto, n: mapa.get(k) }))
  return {
    passo: fixas(passo, IMD_PASSOS),
    assunto: fixas(assunto, IMD_ASSUNTOS),
    uc: [...uc].map(([id, n]) => ({ id, rotulo: nomes.get(id) || 'UC', n })).sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR')),
    semSei: imdFiltrar(lista, { ...f, semSei: true }, hoje).length,
    minhas: imdFiltrar(lista, { ...f, minhas: true }, hoje).length,
  }
}

// Ordem dentro do grupo: com prazo correndo, o mais perto (ou o mais vencido) primeiro; as demais, a mais recente.
function imdOrdenar(lista, hoje = imdHoje()) {
  const prazo = d => (imdPrazo(d, hoje) ? String(d.prazo_em).slice(0, 10) : null)
  const mexeu = d => String(d.ultimo_evento_em || d.atualizado_em || '')
  return [...lista].sort((a, b) => {
    const pa = prazo(a), pb = prazo(b)
    if (pa && pb) return pa.localeCompare(pb)
    if (pa || pb) return pa ? -1 : 1
    return mexeu(b).localeCompare(mexeu(a))
  })
}

// Lista agrupada: por = 'passo' | 'uc' | 'assunto'. Grupo vazio não existe; as fixadas pela pessoa vêm antes.
function imdAgrupar(lista, por = 'passo', fixadas = [], hoje = imdHoje()) {
  const fixa = new Set(fixadas)
  const grupos = []
  const por1 = (id, rotulo, dica, itens) => { if (itens.length) grupos.push({ id, rotulo, dica, itens: imdOrdenar(itens, hoje) }) }
  por1('fixadas', 'Fixadas', 'Escolhidas por você', lista.filter(d => fixa.has(d.id)))
  const soltas = lista.filter(d => !fixa.has(d.id))
  if (por === 'uc') {
    const ucs = new Map(soltas.map(d => [d.uc_id || '', d.uc_id ? d.uc_nome || 'UC' : 'Sem UC']))
    for (const [id, nome] of [...ucs].sort((a, b) => (!a[0]) - (!b[0]) || a[1].localeCompare(b[1], 'pt-BR'))) por1('uc-' + id, nome, '', soltas.filter(d => (d.uc_id || '') === id))
  } else if (por === 'assunto') {
    for (const [k, a] of Object.entries(IMD_ASSUNTOS)) por1('assunto-' + k, a.rotulo, '', soltas.filter(d => (IMD_ASSUNTOS[d.assunto] ? d.assunto : 'outro') === k))
  } else {
    for (const [k, a] of Object.entries(IMD_PASSOS)) por1(k, a.rotulo, a.dica, soltas.filter(d => imdPasso(d, hoje) === k))
  }
  return grupos
}

// Lê códigos de CAR colados (um por linha, vírgula ou espaço). Devolve { validos, invalidos }.
function imdLerCodigosCar(texto) {
  const partes = String(texto || '').toUpperCase().replace(/[‐-―]/g, '-').split(/[\s,;]+/).filter(Boolean)
  const validos = [], invalidos = []
  for (const p of partes) {
    const c = p.replace(/\./g, '')
    if (IMD_RE_CAR.test(c)) { if (!validos.includes(c)) validos.push(c) } else invalidos.push(p)
  }
  return { validos, invalidos }
}

// Frase da situação no SICAR de um CAR ligado (no envio → agora).
function imdSicarFrase(v) {
  const a = v.sicar_no_envio && v.sicar_no_envio.situacao
  const b = v.sicar_atual && v.sicar_atual.situacao
  if (!b) return { texto: 'Sem leitura do SICAR ainda', nivel: 'neutro' }
  if (b === 'CA' && a !== 'CA') {
    const ate = v.sicar_atual.situacao_desde, de = v.sicar_atual.situacao_desde_min
    return { texto: 'Cancelado no SICAR' + (ate ? ` entre ${imdDataBR(de)} e ${imdDataBR(ate)}` : ''), nivel: 'ok' }
  }
  if (a && a !== b) return { texto: `${imdSicarRotulo(a)} no envio → ${imdSicarRotulo(b)} agora`, nivel: 'alerta' }
  return { texto: imdSicarRotulo(b) + (a ? ' (sem mudança desde o envio)' : ''), nivel: 'neutro' }
}

if (typeof module !== 'undefined') {
  module.exports = { IMD_ASSUNTOS, IMD_TIPOS, IMD_SITUACAO, IMD_PASSOS, imdPrazo, imdProximoPasso, imdPasso, imdSituacaoCurta, imdOutrasAcoes,
    imdFiltrar, imdFacetas, imdOrdenar, imdAgrupar, imdAntiga, imdLerCodigosCar, imdSicarFrase, imdDataBR,
    imdSeiProcessoOk, imdSeiDocumentoOk, imdSeiNormProcesso, imdSeiNormDocumento, imdSemSei }
}
