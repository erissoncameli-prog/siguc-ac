// ── App Frota — regras do uso em campo (funções puras: sem tela, sem banco) ──────────────
// Fonte única de: ordem e dependência da fila, o que é queda de rede e o que é recusa, e como a
// fila deste aparelho muda o que a pessoa vê (fcpProjetar*). Nenhuma tela refaz essas contas.
//
// PROJEÇÃO: o servidor é a verdade do que já chegou lá; a fila é a verdade do que a pessoa já fez.
// A tela mostra a soma das duas. Por isso iniciar uma viagem sem sinal muda a tela na hora, e fechar
// e abrir o app não desfaz nada.

const FCP_TIPOS_VIAGEM = ['checkout', 'checkin', 'abrir_direta']

// A viagem avulsa nasce no banco com id = uuid do aparelho (migration 406).
function fcpViagemDa(acao) {
  return acao.tipo === 'abrir_direta' ? acao.uuid_cliente : ((acao.payload && acao.payload.p_viagem_id) || null)
}

// Hora em que a pessoa fez, não a do envio. Ação de versão antiga do app não tem p_ocorrido_em.
function fcpQuandoFoi(acao) {
  const p = acao.payload || {}
  return p.p_ocorrido_em || p.p_data_hora || acao.criado_em
}

// `ordem` é um contador próprio da fila: relógio do celular pode andar para trás. Ação de versão antiga
// não tem ordem e veio antes de qualquer uma que tenha.
function fcpOrdenar(acoes) {
  return (acoes || []).slice().sort((a, b) =>
    (a.ordem || 0) - (b.ordem || 0) || String(a.criado_em).localeCompare(String(b.criado_em)))
}

const _fcpAberta = a => a.status !== 'confirmado'
const _fcpACaminho = a => a.status === 'pendente' || a.status === 'enviando'

// Devolve a ação anterior que precisa ser resolvida antes desta, ou null.
//  1. Nada de uma viagem avulsa vai antes de ela existir no servidor.
//  2. A chegada nunca vai antes da saída, mesmo que a saída tenha sido recusada.
//  3. Saídas e chegadas a caminho mantêm a ordem entre si, inclusive de viagens diferentes.
// Abastecimento e defeito recusados não prendem ninguém: o banco aceita registro atrasado.
function fcpBloqueio(acao, todas) {
  const lista = fcpOrdenar(todas)
  const ate = lista.findIndex(a => a.uuid_cliente === acao.uuid_cliente)
  const viagem = fcpViagemDa(acao)
  for (const e of lista.slice(0, ate < 0 ? lista.length : ate)) {
    if (!_fcpAberta(e)) continue
    const mesma = viagem && fcpViagemDa(e) === viagem
    if (mesma && e.tipo === 'abrir_direta') return e
    if (mesma && e.tipo === 'checkout' && (acao.tipo === 'checkin' || _fcpACaminho(e))) return e
    if (_fcpACaminho(e) && FCP_TIPOS_VIAGEM.includes(e.tipo) && FCP_TIPOS_VIAGEM.includes(acao.tipo)) return e
  }
  return null
}

// O que vem depois e depende desta ação (usado ao apagar um registro recusado).
function fcpDependentes(acao, todas) {
  const lista = fcpOrdenar(todas).filter(_fcpAberta)
  const viagem = fcpViagemDa(acao)
  if (!viagem || !['checkout', 'abrir_direta'].includes(acao.tipo)) return []
  return lista.slice(lista.findIndex(a => a.uuid_cliente === acao.uuid_cliente) + 1).filter(a =>
    fcpViagemDa(a) === viagem && (acao.tipo === 'abrir_direta' || a.tipo === 'checkin'))
}

// Queda de rede, servidor fora do ar ou sessão vencida: o registro está certo, só não chegou. Não conta
// como recusa. Cada navegador diz de um jeito: "Failed to fetch" (Chrome), "Load failed" e "The network
// connection was lost" (iPhone).
function fcpErroDeRede(e) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  if (!e) return false
  if (e.name === 'AbortError' || e.code === 'PRAZO' || e.status === 0 || e.status >= 500) return true
  return /fetch|network|load failed|internet connection|connection was lost|timed? ?out|tempo esgotado|offline|jwt expired|gateway/i
    .test(`${e.message || ''} ${e.code || ''}`)
}

// Recusa por leitura do medidor: a pessoa pode corrigir o número sem perder a hora do registro.
function fcpErroDeLeitura(txt) { return /leitura/i.test(txt || '') }

// ── Projeção ────────────────────────────────────────────────────────────────────────────
// `salvoEm` = quando a lista do servidor foi PEDIDA. Ação confirmada depois disso ainda não está nela.
function _fcpValem(acoes, salvoEm) {
  return fcpOrdenar(acoes).filter(a => _fcpAberta(a) || !salvoEm || (a.sincronizado_em && a.sincronizado_em >= salvoEm))
}

const _FCP_POSICAO = { solicitada: 0, aprovada: 0, nao_realizada: 0, em_andamento: 1, concluida: 2 }

// Maior leitura já feita neste aparelho para cada veículo.
function fcpLeituras(acoes, viagens) {
  const porViagem = {}
  ;(viagens || []).forEach(v => { porViagem[v.id] = v.veiculo_id })
  const m = {}
  ;(acoes || []).forEach(a => {
    const p = a.payload || {}
    const veic = p.p_veiculo_id || porViagem[fcpViagemDa(a)]
    if (veic && p.p_medida != null) m[veic] = Math.max(m[veic] || 0, Number(p.p_medida))
  })
  return m
}

function fcpProjetarViagens(lista, acoes, { salvoEm = null, veiculos = [], motorista = {} } = {}) {
  const valem = _fcpValem(acoes, salvoEm)
  const saida = (lista || []).map(v => ({ ...v }))
  const achar = id => saida.find(v => v.id === id)

  valem.forEach(a => {
    const p = a.payload || {}
    if (a.tipo === 'abrir_direta' && !achar(a.uuid_cliente)) {
      const ve = veiculos.find(x => x.id === p.p_veiculo_id) || {}
      const em = fcpQuandoFoi(a)
      saida.unshift({
        id: a.uuid_cliente, status: 'em_andamento', status_efetivo: 'em_andamento', aberta_direto: true,
        destino: p.p_destino, finalidade: p.p_finalidade, motorista_id: motorista.id, motorista_nome: motorista.nome,
        veiculo_id: p.p_veiculo_id, veiculo_modelo: ve.modelo || 'Veículo', veiculo_placa: ve.placa || '', veiculo_medidor: ve.medidor || 'hodometro',
        veiculo_hodometro_km: ve.hodometro_km, veiculo_horimetro_horas: ve.horimetro_horas,
        data_saida_prevista: em, data_retorno_prevista: em, checkout_em: em, _semRetorno: true,
        [ve.medidor === 'horimetro' ? 'horas_saida' : 'km_saida']: p.p_medida, combustivel_saida_pct: p.p_combustivel_pct,
      })
    }
    const v = achar(fcpViagemDa(a))
    if (!v) return
    const horas = v.veiculo_medidor === 'horimetro'
    const posicao = _FCP_POSICAO[v.status]
    if (a.tipo === 'checkout' && posicao === 0) {
      Object.assign(v, { status: 'em_andamento', status_efetivo: 'em_andamento', motivo_nao_realizacao: null, checkout_em: fcpQuandoFoi(a),
        [horas ? 'horas_saida' : 'km_saida']: p.p_medida, combustivel_saida_pct: p.p_combustivel_pct })
    } else if (a.tipo === 'checkin' && posicao === 1) {
      Object.assign(v, { status: 'concluida', status_efetivo: 'concluida', checkin_em: fcpQuandoFoi(a),
        [horas ? 'horas_chegada' : 'km_chegada']: p.p_medida, combustivel_chegada_pct: p.p_combustivel_pct,
        avarias: p.p_avarias || null, observacoes_checkin: p.p_observacoes || null })
    }
    if (_fcpAberta(a)) {
      v._naFila = (v._naFila || 0) + 1
      if (a.status === 'falha_permanente' && !v._recusa) v._recusa = { uuid: a.uuid_cliente, tipo: a.tipo, erro: a.erro }
    }
  })

  const leituras = fcpLeituras(valem, saida)
  saida.forEach(v => {
    const m = leituras[v.veiculo_id]
    if (m == null) return
    const campo = v.veiculo_medidor === 'horimetro' ? 'veiculo_horimetro_horas' : 'veiculo_hodometro_km'
    v[campo] = Math.max(Number(v[campo]) || 0, m)
  })
  return saida
}

// Abastecimentos ainda no aparelho entram na lista com as mesmas chaves da view.
function fcpProjetarAbastecimentos(lista, acoes, { salvoEm = null, veiculos = [], viagens = [] } = {}) {
  const jaTem = new Set((lista || []).map(a => a.uuid_cliente).filter(Boolean))
  const novos = _fcpValem(acoes, salvoEm).filter(a => a.tipo === 'abastecimento' && !jaTem.has(a.uuid_cliente)).map(a => {
    const p = a.payload
    const vi = viagens.find(v => v.id === p.p_viagem_id && v.veiculo_id === p.p_veiculo_id)
    const ve = veiculos.find(x => x.id === p.p_veiculo_id) || (vi && { placa: vi.veiculo_placa, modelo: vi.veiculo_modelo, medidor: vi.veiculo_medidor }) || {}
    return {
      id: a.uuid_cliente, uuid_cliente: a.uuid_cliente, status: _fcpAberta(a) ? 'na_fila' : 'pendente', codigo: null,
      veiculo_id: p.p_veiculo_id, viagem_id: p.p_viagem_id, data_hora: fcpQuandoFoi(a),
      medida_no_abastecimento: p.p_medida, litros: p.p_litros, litros_final: p.p_litros, preco_litro: p.p_preco_litro,
      valor_total: p.p_valor_total, valor_final: p.p_valor_total, posto_nome: p.p_posto_nome,
      ...(nota => nota ? { cupom_chave: nota.chave, posto_cnpj: nota.cnpj } : {})(typeof fcuLer === 'function' && fcuLer(p.p_cupom)),
      placa: ve.placa || '', modelo: ve.modelo || 'Veículo', medidor: ve.medidor || 'hodometro',
    }
  })
  return novos.concat(lista || []).sort((a, b) => String(b.data_hora).localeCompare(String(a.data_hora)))
}

// ── A viagem do centro da tela ──────────────────────────────────────────────────────────
// Em andamento vence; senão a próxima a sair. O resto vem em "Depois desta".
function fcpCentro(viagens) {
  const g = fvAgrupar(viagens)
  const curso = g.andamento.slice().sort((a, b) => String(b.checkout_em || '').localeCompare(String(a.checkout_em || '')))
  const fila = curso.concat(g.futura)
  return { centro: fila[0] || null, depois: fila.slice(1) }
}

// ── Leitura do medidor digitada ─────────────────────────────────────────────────────────
function fcpNumero(txt) {
  const t = String(txt == null ? '' : txt).trim()
  if (!/^\d+([.,]\d*)?$/.test(t)) return null
  return Number(t.replace(',', '.'))
}

// `alta` avisa e deixa seguir: a última leitura do sistema é que pode estar velha.
const FCP_SALTO = { hodometro: 2000, horimetro: 100 }
function fcpAvaliarLeitura(txt, ultima, medidor) {
  const un = medidor === 'horimetro' ? 'h' : 'km'
  const n = fcpNumero(txt)
  const casas = x => (Number(x) % 1 ? 1 : 0)
  const tem = ultima != null && Number(ultima) > 0
  if (n == null) return { nivel: 'vazia', valor: null, texto: tem ? `Última leitura: ${formatNum(ultima, casas(ultima))} ${un}` : 'Digite o número do painel' }
  if (!tem) return { nivel: 'boa', valor: n, texto: 'Primeira leitura deste veículo' }
  const d = Math.round((n - Number(ultima)) * 10) / 10
  if (d < 0) return { nivel: 'baixa', valor: n, texto: `Menor que a última leitura, ${formatNum(ultima, casas(ultima))} ${un}` }
  if (d > FCP_SALTO[medidor === 'horimetro' ? 'horimetro' : 'hodometro']) return { nivel: 'alta', valor: n, texto: `Confira: ${formatNum(d, casas(d))} ${un} a mais que a última` }
  return { nivel: 'boa', valor: n, texto: d === 0 ? 'Igual à última leitura' : `${formatNum(d, casas(d))} ${un} desde a última leitura` }
}

// ── Datas do jeito que se fala ──────────────────────────────────────────────────────────
const _FCP_DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
function fcpHora(iso) { return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) }
function fcpDia(iso, agora = new Date()) {
  const d = new Date(iso)
  const zero = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dif = Math.round((zero(d) - zero(agora)) / 86400000)
  if (dif === 0) return 'hoje'
  if (dif === 1) return 'amanhã'
  if (dif === -1) return 'ontem'
  if (dif > 1 && dif < 7) return _FCP_DIAS[d.getDay()]
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}
function fcpQuando(iso, agora) { return `${fcpDia(iso, agora)} às ${fcpHora(iso)}` }

if (typeof module !== 'undefined') module.exports = { fcpProjetarViagens, fcpAvaliarLeitura, fcpOrdenar, fcpBloqueio, fcpDependentes, fcpErroDeRede, fcpQuandoFoi, fcpViagemDa }
