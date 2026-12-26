// ── App Frota — gestão: Painel, Viagens (responder e acompanhar) e Veículos ──────────────────
// Par de mesa da aprovação: pages/frota-viagens.html. Regra, campo ou RPC nova entra nos dois.
// Ordem de serviço, contratos e cadastro são só na mesa.

let _fg = { viagens: [], veiculos: [], motoristas: [], planos: [], avisos: [], meses: null, usados: [] }

async function fgCarregarGuardado() {
  const g = await fmGuardado('gestor_cache')
  _fg = { viagens: [], veiculos: [], motoristas: [], planos: [], avisos: [], meses: null, usados: [], ...(g || {}) }
  fgSelos()
  return !!g
}
const fgPedidos = () => _fg.viagens.filter(v => v.status === 'solicitada').sort((a, b) => new Date(a.data_saida_prevista) - new Date(b.data_saida_prevista))
const fgAtraso = v => v.status === 'em_andamento' && v.data_retorno_prevista ? Math.max(0, (Date.now() - new Date(v.data_retorno_prevista)) / 3600e3) : 0
const fgCurso = () => _fg.viagens.filter(v => v.status === 'em_andamento').sort((a, b) => fgAtraso(b) - fgAtraso(a) || new Date(a.data_retorno_prevista) - new Date(b.data_retorno_prevista))
const fgAtrasoTexto = h => h >= 48 ? `${Math.floor(h / 24)} dias de atraso` : `${Math.max(1, Math.round(h))} h de atraso`
function fgPlano(p) {
  const usoVencido = p.restante_uso != null && p.restante_uso <= 0, usoPerto = p.restante_uso != null && p.restante_uso > 0 && p.restante_uso <= p.intervalo_km * 0.1
  const diaVencido = p.restante_dias != null && p.restante_dias <= 0, diaPerto = p.restante_dias != null && p.restante_dias > 0 && p.restante_dias <= 15
  return usoVencido || diaVencido ? 'vencida' : usoPerto || diaPerto ? 'perto' : 'ok'
}
const fgVencidas = () => _fg.planos.filter(p => fgPlano(p) === 'vencida')
function fgSelos() { fmSelo('viagens', fgPedidos().length); fmSelo('veiculos', _fg.avisos.length + fgVencidas().length) }

async function fgAtualizar() {
  const [viagens, veiculos, motoristas, planos, avisos] = await Promise.all([
    fmBuscar(() => db.from('vw_frota_viagens_detalhe').select('*').in('status', ['solicitada', 'em_andamento']).order('data_saida_prevista', { ascending: false }).limit(100)),
    fmBuscar(() => db.from('frota_veiculos').select('id,placa,modelo,tipo,status,capacidade_passageiros,setor_id,dedicado_setor,setor:unidades_organizacionais(sigla,nome)').eq('ativo', true).neq('status', 'baixado').order('placa')),
    fmBuscar(() => db.from('frota_motoristas').select('id,nome,cnh_validade,habilitacao_fluvial_validade,status').eq('ativo', true).eq('status', 'ativo').order('nome')),
    fmBuscar(() => db.from('vw_frota_manutencoes_pendentes').select('*')),
    fmBuscar(() => db.from('vw_frota_comunicados_manutencao').select('*').eq('status', 'pendente').order('criado_em', { ascending: false })),
  ])
  // Pedido cuja data já passou não é mais fila: o banco recusa aprovar (trigger da 241) e encerra sozinho.
  if (viagens) _fg.viagens = viagens.filter(v => fvGrupo(v) !== 'passada')
  if (veiculos) _fg.veiculos = veiculos
  if (motoristas) _fg.motoristas = motoristas
  if (planos) _fg.planos = planos.filter(p => fgPlano(p) !== 'ok')
  if (avisos) _fg.avisos = avisos
  if (viagens) fmGuardar('gestor_cache', { ..._fg, viagens: _fg.viagens.map(_fmSemSaude) })
  if (_modoAtivo !== 'gestor') return
  fgSelos(); fmRepintar()
  fgAtualizarNumeros()
}

// Números das viagens concluídas: só as colunas da conta, uma vez a cada 30 minutos.
let _fgNumerosEm = 0
async function fgAtualizarNumeros() {
  if (Date.now() - _fgNumerosEm < 30 * 60e3) return
  const feitas = await fmBuscar(() => db.from('vw_frota_viagens_detalhe').select('veiculo_id,veiculo_placa,veiculo_modelo,veiculo_medidor,km_saida,km_chegada,avarias,checkin_em,data_saida_prevista')
    .eq('status', 'concluida').order('checkin_em', { ascending: false }).limit(500))
  if (!feitas) return
  _fgNumerosEm = Date.now()
  const meses = {}, por = {}, desde = _mesChave(new Date()) - 5
  feitas.forEach(v => {
    const k = _mesChave(fmDataViagem(v))
    if (k < desde) return
    const m = meses[k] = meses[k] || { n: 0, km: 0, avarias: 0 }
    m.n++; if (v.avarias) m.avarias++
    if (v.veiculo_medidor !== 'horimetro' && v.km_saida != null && v.km_chegada != null) m.km += Math.max(0, v.km_chegada - v.km_saida)
    if (v.veiculo_id) { const c = por[v.veiculo_id] = por[v.veiculo_id] || { nome: `${v.veiculo_modelo}, ${v.veiculo_placa}`, n: 0 }; c.n++ }
  })
  _fg.meses = meses; _fg.usados = Object.values(por).sort((a, b) => b.n - a.n).slice(0, 5)
  fmGuardar('gestor_cache', { ..._fg, viagens: _fg.viagens.map(_fmSemSaude) })
  if (_modoAtivo === 'gestor') fmRepintar()
}

// ── Painel ──
let _fgMes = null
function fgMostrarMes(m) { _fgMes = m; renderFgPainel() }
function renderFgPainel() {
  const ped = fgPedidos(), curso = fgCurso(), atras = curso.filter(v => fgAtraso(v)).length, venc = fgVencidas().length, livres = _fg.veiculos.filter(v => v.status === 'disponivel').length
  const mes = _fgMes ?? _mesChave(new Date()), doMes = _fg.meses?.[mes] || { n: 0, km: 0, avarias: 0 }
  const mudou = fmPintar(`
    <section class="fin-heroi" aria-label="Pedidos de viagem">
      ${fmHeroiTopo(`${fmSaudacao()}, ${esc(fmPrimeiroNome(fmMeuNome()))}`)}
      <h1>${ped.length ? `${fmPlural(ped.length, 'pedido espera', 'pedidos esperam')} resposta` : 'Nenhum pedido esperando'}</h1>
      <p>${ped.length ? `${ped.length > 1 ? 'O primeiro sai' : 'Sai'} ${esc(fcpQuando(ped[0].data_saida_prevista))}, para ${esc(ped[0].destino)}.` : 'Quando alguém pedir uma viagem, ela aparece aqui.'}</p>
      ${ped.length ? `<button type="button" class="fca-pri" data-guia="responder" onclick="${ped.length === 1 ? `fgAbrirViagem('${ped[0].id}')` : "fmAba('viagens')"}">${ped.length === 1 ? 'Responder' : 'Ver os pedidos'}</button>` : ''}
    </section>
    <div class="fcs-num" style="margin-top:0;border-top:0">
      ${fmNum(curso.length, curso.length === 1 ? 'veículo em viagem' : 'veículos em viagem', { acao: "fmAba('viagens')" })}
      ${fmNum(atras, 'sem registro de chegada', { acao: "fmAba('viagens')", cls: atras ? 'erro' : '' })}
      ${fmNum(livres, livres === 1 ? 'veículo livre' : 'veículos livres', { acao: "fmAba('veiculos')" })}
      ${fmNum(venc, venc === 1 ? 'revisão vencida' : 'revisões vencidas', { acao: "fmAba('veiculos')", cls: venc ? 'erro' : '' })}</div>
    <div class="fcs-corpo">
      ${_fg.avisos.length ? fmLn({ icone: 'wrench', titulo: fmPlural(_fg.avisos.length, 'aviso de defeito', 'avisos de defeito'), sub: fmSub('Dos motoristas, sem análise'), acao: "fmAba('veiculos')" }) : ''}
      ${_fg.meses ? `${fmTL('Viagens feitas por mês')}${fmBarras(mes, m => _fg.meses[m]?.n || 0, 'Viagens', 'fgMostrarMes')}
        <div class="fcs-num" style="margin-top:12px">${fmNum(formatNum(doMes.km, 0), 'km no mês')}${fmNum(doMes.avarias, 'com avaria no mês', { cls: doMes.avarias ? 'erro' : '' })}</div>
        ${_fg.usados.length ? fmTL('Veículos mais usados em 6 meses') + _fg.usados.map(u => fmLn({ icone: 'truck', titulo: esc(u.nome), dir: fmPlural(u.n, 'viagem', 'viagens'), seta: false })).join('') : ''}` : ''}
    </div>`)
  if (mudou) fmPintarAvatar()
}

// ── Viagens ──
const fgLinha = v => fmLn({ dia: v.data_saida_prevista, titulo: esc(v.destino), acao: `fgAbrirViagem('${v.id}')`, sub: v.status === 'solicitada'
  ? fmSub([fcpHora(v.data_saida_prevista), fmPassageirosTexto(v)].filter(Boolean).join(', ')) + fmSub(`${esc(v.solicitante_nome || '')}${v.setor_sigla ? `, ${esc(v.setor_sigla)}` : ''}`)
  : fmSub(`${esc(v.motorista_nome || 'Sem motorista')}, ${esc(v.veiculo_placa || '')}`) + (fgAtraso(v) ? fmSub(fgAtrasoTexto(fgAtraso(v)), 'erro') : fmSub(`Volta ${fcpQuando(v.data_retorno_prevista)}`)) })
function renderFgViagens() {
  const ped = fgPedidos(), curso = fgCurso()
  fmPintar(`${fmTitulo('Viagens')}<div class="fcs-corpo">
    ${fmTL('Para responder')}${ped.length ? ped.map(fgLinha).join('') : '<p class="fm-texto fraco" style="margin:6px 4px 10px">Nenhum pedido esperando.</p>'}
    ${fmTL('Em viagem')}${curso.length ? curso.map(fgLinha).join('') : '<p class="fm-texto fraco" style="margin:6px 4px 10px">Nenhum veículo na rua agora.</p>'}
    ${curso.some(v => fgAtraso(v)) ? '<p class="fm-texto fraco" style="margin:10px 4px 0">Quem está atrasado só pode ser escalado de novo depois de concluir a viagem.</p>' : ''}</div>`)
}
function fgAbrirViagem(id) {
  const v = _fg.viagens.find(x => x.id === id)
  if (!v) return toast('Esta viagem já foi respondida ou encerrada.')
  const pedido = v.status === 'solicitada', un = v.km_saida != null ? 'km' : 'h', leitura = v.km_saida ?? v.horas_saida
  fmFolha({
    titulo: v.destino,
    corpo: [fgAtraso(v) ? `<p class="fm-nota erro">${fgAtrasoTexto(fgAtraso(v))}, sem registro de chegada.</p>` : '',
      fmDet('Pediu', `${esc(v.solicitante_nome || '')}${v.setor_sigla ? ` (${esc(v.setor_sigla)})` : ''}${v.solicitante_telefone ? `<br>${fmLinkWhatsapp(v.solicitante_telefone)}` : ''}`),
      fmDet('Trajeto', v.cidade_destino ? `${esc(v.cidade_origem || 'Rio Branco')} até ${esc(v.cidade_destino)}` : ''), fmDet('Motivo', esc(v.finalidade || '')),
      fmDet('Saída', v.checkout_em ? `${fcpQuando(v.checkout_em)}${fvRecebidoDepois(v.checkout_em, v.checkout_recebido_em)}${leitura != null ? `, com ${formatNum(leitura, 0)} ${un}` : ''}` : fcpQuando(v.data_saida_prevista)), fmDet('Retorno', fcpQuando(v.data_retorno_prevista)),
      fmDet('Motorista', v.motorista_nome ? `${esc(v.motorista_nome)}${v.motorista_telefone ? `<br>${fmLinkWhatsapp(v.motorista_telefone)}` : ''}` : ''), fmDet('Veículo', v.veiculo_placa ? `${esc(v.veiculo_modelo || '')} (${esc(v.veiculo_placa)})` : ''),
      fmDet('Passageiros', fpDaViagem(v).length ? fpResumoHTML(v) : v.passageiros ? String(v.passageiros) : ''), fmDet('Avaria', esc(v.avarias || ''))].join(''),
    botoes: pedido ? '<button class="btn btn-secondary" data-a="recusar">Recusar</button><button class="btn btn-primary" data-a="aprovar">Aprovar</button>' : '',
    aoTocar: (a, { fechar }) => { if (a === 'aprovar') { fechar(); abrirAprovar(id) } else if (a === 'recusar') fgRecusar(v, fechar) },
  })
}
async function fgRecusar(v, fechar) {
  const motivo = await fmEscrever({ titulo: 'Recusar o pedido', rotulo: 'Motivo (quem pediu vai ler)', ok: 'Recusar', obrigatorio: 'Conte o motivo da recusa.', perigo: true })
  if (motivo === null) return
  if (await fgEnviar('frota_recusar_viagem', { p_viagem_id: v.id, p_motivo: motivo })) { fechar(); fmConfirmou('Pedido recusado.'); fgAtualizar() }
}
async function fgEnviar(rpc, args) {
  try {
    const { error } = await _fComLimite(db.rpc(rpc, args), 25e3)
    if (error) throw error
    return true
  } catch (e) { toast(fcpErroDeRede(e) ? 'Sem sinal. Nada foi enviado: tente de novo com internet.' : e.message || 'Não deu para enviar.', 'error'); return false }
}

// ── Veículos: defeitos avisados, revisões e situação de cada um ──
const FG_VEIC = { disponivel: ['Livre', 'boa'], em_viagem: ['Em viagem', ''], em_manutencao: ['Em manutenção', 'aviso'], cedido: ['Cedido', ''] }
function renderFgVeiculos() {
  fmPintar(`${fmTitulo('Veículos')}<div class="fcs-corpo">
    ${_fg.avisos.length ? fmTL('Defeitos avisados') + _fg.avisos.map(c => fmLn({ icone: 'alert-triangle', titulo: `${esc(c.veiculo_modelo || '')}, ${esc(c.veiculo_placa || '')}`, acao: `fgAbrirDefeito('${c.id}')`,
      sub: fmSub(esc(String(c.descricao || '').slice(0, 90))) + fmSub(`${esc(c.motorista_nome || '')}, ${fcpDia(c.criado_em)}`) })).join('') : ''}
    ${_fg.planos.length ? fmTL('Revisões') + [..._fg.planos].sort((a, b) => (fgPlano(b) === 'vencida') - (fgPlano(a) === 'vencida')).map(p => fmLn({ icone: 'wrench', titulo: esc(p.item || 'Revisão'), sub: fmSub(`${esc(p.modelo || '')}, ${esc(p.placa || '')}`),
      dir: fgPlano(p) === 'vencida' ? 'Vencida' : 'Perto', dirCls: fgPlano(p) === 'vencida' ? 'erro' : 'aviso', seta: false })).join('') : ''}
    ${fmTL('Situação da frota')}${_fg.veiculos.map(v => { const [n, c] = FG_VEIC[v.status] || [esc(v.status), '']; return fmLn({ icone: 'truck', titulo: esc(v.modelo || ''), sub: fmSub(esc(v.placa || '') + (v.dedicado_setor ? `, do setor ${esc(v.setor?.sigla || '')}` : '')), dir: n, dirCls: c, seta: false }) }).join('') || '<div class="fin-vazio">Nenhum veículo cadastrado.</div>'}
    </div>`)
}
function fgAbrirDefeito(id) {
  const c = _fg.avisos.find(x => String(x.id) === id)
  if (!c) return
  const { ov } = fmFolha({
    titulo: `${c.veiculo_modelo || ''}, ${c.veiculo_placa || ''}`,
    corpo: `<p class="fm-texto">${esc(c.descricao || '')}</p>
      ${c.fotos_urls?.length ? `<div class="fm-fotos">${c.fotos_urls.map(u => `<a ${frotaFotoAttr(u)} target="_blank" rel="noopener"><img ${frotaFotoAttr(u)} alt="Foto do defeito"></a>`).join('')}</div>` : ''}
      ${fmDet('Avisou', esc(c.motorista_nome || ''))}${fmDet('Quando', fcpQuando(c.criado_em))}<p class="fm-texto fraco" style="margin-top:10px">A ordem de serviço é aberta no computador, em Manutenção.</p>`,
    botoes: '<button class="btn btn-secondary" data-a="descartar">Descartar o aviso</button>',
    aoTocar: async (a, { fechar }) => {
      const motivo = await fmEscrever({ titulo: 'Descartar o aviso?', texto: 'Use quando não há defeito. O motorista vê que foi descartado.', rotulo: 'Motivo (se quiser)', ok: 'Descartar', perigo: true })
      if (motivo === null) return
      try {
        const { error } = await _fComLimite(db.from('frota_comunicados_manutencao').update({ status: 'descartado', motivo_descarte: motivo || null, validado_por: _usuario.id, validado_em: new Date().toISOString() }).eq('id', c.id), 20e3)
        if (error) throw error
        fechar(); fmConfirmou('Aviso descartado.'); fgAtualizar()
      } catch (e) { toast(fcpErroDeRede(e) ? 'Sem sinal. O aviso continua aberto.' : e.message || 'Não deu para descartar.', 'error') }
    },
  })
  frotaAssinarFotos(ov)
}

// ═══ Aprovar: veículo e motorista, em uma ou mais linhas ════════════════════════════════════════
// Quantos veículos o grupo pede é decisão do banco (frota_sugerir_alocacao, migration 242), nunca um número fixo aqui.
// Veículo só vem escolhido em viagem entre cidades, onde há rodízio.
let _ap = null

const fgMotoristaApto = m => [m.cnh_validade, m.habilitacao_fluvial_validade].every(d => !d || new Date(d) >= new Date())
const apOpMotoristas = id => '<option value="">Escolha</option>' + _fg.motoristas.map(m => `<option value="${m.id}" ${m.id === id ? 'selected' : ''} ${fgMotoristaApto(m) ? '' : 'disabled'}>${esc(m.nome)}${fgMotoristaApto(m) ? '' : ' (habilitação vencida)'}</option>`).join('')
// Dedicado a um setor fica travado até a gestão liberar, com justificativa (vai para a trilha da viagem).
const apOpVeiculos = id => '<option value="">Escolha</option>' + _fg.veiculos.map(x => {
  const livre = _ap.livres.has(x.id), preso = x.dedicado_setor && !_ap.liberar
  const nota = x.dedicado_setor ? ` (do setor ${esc(x.setor?.sigla || '')}${livre || preso ? '' : ', ocupado'})` : livre ? '' : ` (${(FG_VEIC[x.status] || ['ocupado'])[0] === 'Livre' ? 'ocupado nesses dias' : FG_VEIC[x.status][0].toLowerCase()})`
  return `<option value="${x.id}" ${x.id === id ? 'selected' : ''} ${preso || !livre ? 'disabled' : ''}>${esc(x.modelo)}, ${esc(x.placa)}${x.capacidade_passageiros ? `, ${x.capacidade_passageiros} lugares` : ''}${nota}</option>`
}).join('')
const apPessoas = () => Number(_ap.v.passageiros) || 0
const apArgs = v => ({ p_cidade_origem: v.cidade_origem, p_cidade_destino: v.cidade_destino, p_inicio: v.data_saida_prevista, p_fim: v.data_retorno_prevista, p_passageiros: v.passageiros || null })

async function abrirAprovar(id) {
  const v = _fg.viagens.find(x => x.id === id)
  if (!v) return
  // Par da mesa: o banco recusa aprovar viagem de janela vencida (trigger da migration 241).
  if (fvStatus(v) === 'nao_realizada') return toast('O retorno previsto já passou. Peça um novo pedido a quem solicitou.', 'error')
  _ap = { v, livres: new Set(), linhas: [], fila: [], liberar: false, justif: '', aviso: '', verFila: false }
  const ap = _ap
  ap.folha = fmFolha({ titulo: `Aprovar: ${v.destino}`, corpo: `<div data-ap>${[64, 96, 64].map(h => fwSkeleton(h)).join('<br>')}</div>`,
    botoes: '<button class="btn btn-primary" id="btn-confirmar-aprovar" data-a="aprovar" disabled>Aprovar viagem</button>', aoFechar: () => { if (_ap === ap) _ap = null },
    aoTocar: (a, { fechar }) => {
      if (a === 'aprovar') confirmarAprovar()
      else if (a === 'tentar') { fechar(); abrirAprovar(id) } else if (a === 'fila') { ap.verFila = !ap.verFila; apPintar() } else if (a === 'mais') { ap.linhas.push({ veiculo_id: null, motorista_id: null, passageiros: 0 }); apPintar() } else if (a.startsWith('tira:')) { fpRemoverLinhaComPassageiros(ap.linhas, +a.slice(5)); if (ap.linhas.length === 1) ap.linhas[0].passageiros = apPessoas(); apPintar() }
    } })
  const corpo = ap.folha.ov.querySelector('[data-ap]')
  corpo.addEventListener('input', e => {
    const c = e.target.dataset.c, l = ap.linhas[e.target.dataset.i]
    if (c === 'passageiros') { l.passageiros = parseInt(e.target.value) || 0; apConferir() } else if (c === 'justif') ap.justif = e.target.value
  })
  corpo.addEventListener('change', async e => {
    const c = e.target.dataset.c
    if (c === 'veiculo_id' || c === 'motorista_id') { ap.linhas[e.target.dataset.i][c] = e.target.value || null; apConferir() }
    if (c === 'liberar') { ap.liberar = e.target.checked; await apBuscarLivres(ap); if (_ap === ap) apPintar() }
  })
  const [ok, sugestao, fila] = await Promise.all([apBuscarLivres(ap), fmBuscar(() => db.rpc('frota_sugerir_alocacao', { p_viagem_id: id })),
    v.intermunicipal ? fmBuscar(() => db.rpc('frota_sugerir_motorista_escala', apArgs(v))) : null])
  if (_ap !== ap) return
  if (!ok) { corpo.innerHTML = '<div class="fin-vazio">Sem sinal para ver os veículos livres.<button type="button" class="fca-pri" data-a="tentar">Tentar de novo</button></div>'; return }
  ap.fila = fila || []; ap.sugestao = sugestao || []
  const n = ap.sugestao.length
  ap.linhas = n > 1 ? ap.sugestao.map(s => ({ veiculo_id: v.intermunicipal ? s.veiculo_id : null, motorista_id: null, passageiros: s.passageiros_sugeridos })) : [{ veiculo_id: null, motorista_id: null, passageiros: apPessoas() }]
  if (n > 1) fpDistribuirLinhas(ap.linhas, v)
  ap.fila.filter(x => x.sugerido).forEach((x, i) => { if (ap.linhas[i]) ap.linhas[i].motorista_id = x.motorista_id })
  ap.aviso = fpAvisoDivisaoHTML(n, apPessoas(), ap.sugestao.reduce((s, x) => s + (x.capacidade_passageiros || 0), 0), !!v.intermunicipal)
  document.getElementById('btn-confirmar-aprovar').disabled = false
  apPintar()
}
async function apBuscarLivres(ap) {
  const r = await fmBuscar(() => db.rpc('frota_veiculos_disponiveis', { p_inicio: ap.v.data_saida_prevista, p_fim: ap.v.data_retorno_prevista, p_incluir_dedicados: ap.liberar }))
  if (r) ap.livres = new Set(r.map(x => x.id))
  return !!r
}
function fpMoverAlocacao(idPassageiro, novo) { fpMoverPassageiro(_ap.linhas, idPassageiro, novo); apPintar() }

function apPintar() {
  const { v, linhas, fila } = _ap, varias = linhas.length > 1, vez = fila.filter(x => x.sugerido)
  const corpo = _ap.folha.ov.querySelector('[data-ap]')
  corpo.innerHTML = `
    <p class="fm-texto">Sai ${fcpQuando(v.data_saida_prevista)} e volta ${fcpQuando(v.data_retorno_prevista)}${fmPassageirosTexto(v) ? `, com ${fmPassageirosTexto(v)}` : ''}.</p>
    ${fpAlertaNecessidadesHTML(v)}
    ${_ap.aviso ? `<div class="fm-nota aviso">${_ap.aviso}</div>` : ''}
    ${!_ap.livres.size ? '<div class="fm-nota erro">Nenhum veículo livre nesses dias.</div>' : ''}
    ${linhas.map((l, i) => `<fieldset class="fap-l">${varias ? `<legend>Veículo ${i + 1}</legend>` : ''}
      <label class="fm-campo">Veículo<select data-c="veiculo_id" data-i="${i}">${apOpVeiculos(l.veiculo_id)}</select></label>
      <label class="fm-campo">Motorista<select data-c="motorista_id" data-i="${i}">${apOpMotoristas(l.motorista_id)}</select></label>
      ${varias ? `<label class="fm-campo">Pessoas neste veículo<input data-c="passageiros" data-i="${i}" inputmode="numeric" value="${l.passageiros || ''}"></label>${fpChipsLinhaHTML(linhas, i, v, 'fpMoverAlocacao')}` : ''}
      <p class="fm-nota aviso" data-cap="${i}" hidden></p>
      ${varias ? `<button type="button" class="fm-apagar" data-a="tira:${i}">Tirar este veículo</button>` : ''}</fieldset>`).join('')}
    ${varias ? '<p class="fm-texto" data-total></p>' : ''}
    <button type="button" class="fcs-mais" data-a="mais">${varias ? 'Pôr mais um veículo' : 'Dividir em mais de um veículo'}</button>
    ${v.intermunicipal ? (fila.length ? `<div class="fin-ln">${fwAvatarMotorista(vez[0]?.foto_url, vez[0]?.nome || '', 48)}<span class="fin-m"><b>${esc(vez.map(x => x.nome).join(', '))}</b><span>${vez.length > 1 ? 'Motoristas' : 'Motorista'} da vez: há mais tempo sem viagem entre cidades. Dá para trocar.</span></span></div>
      <button type="button" class="fcs-mais" data-a="fila">${_ap.verFila ? 'Esconder a fila' : 'Ver a fila'}</button>
      ${_ap.verFila ? fila.map((x, i) => fmLn({ titulo: `${i + 1}. ${esc(x.nome)}`, sub: fmSub(x.ultima_viagem ? `Última em ${formatData(x.ultima_viagem)}, ${fmPlural(x.total_viagens, 'viagem', 'viagens')} no total` : 'Ainda não fez viagem entre cidades') })).join('') : ''}`
      : '<div class="fm-nota">Nenhum motorista da escala está livre nesses dias. Escolha à mão.</div>') : ''}
    ${_fg.veiculos.some(x => x.dedicado_setor) ? `<label class="fm-marca"><input type="checkbox" data-c="liberar" ${_ap.liberar ? 'checked' : ''}> Liberar veículo que é de um setor</label>
      ${_ap.liberar ? `<label class="fm-campo">Por que liberar (fica registrado na viagem)<textarea data-c="justif" rows="2">${esc(_ap.justif)}</textarea></label>` : ''}` : ''}`
  frotaAssinarFotos(corpo)
  apConferir()
}
// Avisa sem redesenhar: refazer a tela tiraria o teclado de quem está digitando.
function apConferir() {
  const ov = _ap.folha.ov
  _ap.linhas.forEach((l, i) => {
    const el = ov.querySelector(`[data-cap="${i}"]`), x = _fg.veiculos.find(y => y.id === l.veiculo_id), cap = x?.capacidade_passageiros
    el.hidden = !cap || (l.passageiros || 0) <= cap
    if (!el.hidden) el.textContent = `Cabem ${cap} pessoas além do motorista, e são ${l.passageiros}.`
  })
  const t = ov.querySelector('[data-total]')
  if (t) { const n = _ap.linhas.reduce((s, l) => s + (l.passageiros || 0), 0); t.textContent = `${n} de ${apPessoas()} pessoas distribuídas.`; t.style.color = n === apPessoas() ? '' : 'var(--ca-erro)' }
}

async function confirmarAprovar() {
  const ap = _ap, { linhas, v } = ap, varias = linhas.length > 1, veic = l => _fg.veiculos.find(x => x.id === l.veiculo_id)
  if (linhas.some(l => !l.veiculo_id || !l.motorista_id)) return toast('Escolha o veículo e o motorista.', 'error')
  if (varias && linhas.some(l => !l.passageiros)) return toast('Diga quantas pessoas vão em cada veículo.', 'error')
  const total = linhas.reduce((s, l) => s + (l.passageiros || 0), 0)
  if (varias && total !== apPessoas()) return toast(`São ${apPessoas()} pessoas, e ${total} estão distribuídas.`, 'error')
  if (linhas.some(l => veic(l)?.dedicado_setor)) {
    if (!ap.liberar) return toast('Este veículo é de um setor. Marque a liberação para usar.', 'error')
    if (!ap.justif.trim()) return toast('Conte por que liberar o veículo do setor.', 'error')
  }
  const cheio = linhas.map(veic).find((x, i) => x?.capacidade_passageiros && (linhas[i].passageiros || 0) > x.capacidade_passageiros)
  if (cheio && !varias && !await fmPerguntar({ titulo: 'Mais gente do que cabe', ok: 'Aprovar assim', texto: `No ${cheio.modelo} cabem ${cheio.capacidade_passageiros} pessoas além do motorista, e a viagem tem ${apPessoas()}.` })) return
  if (_ap !== ap) return
  const restaurar = btnEspera(document.getElementById('btn-confirmar-aprovar')), extra = { p_liberar_dedicado: ap.liberar, p_justificativa: ap.justif.trim() || null }
  const ok = varias ? await fgEnviar('frota_aprovar_viagem_multipla', { p_viagem_id: v.id, ...extra, p_alocacoes: linhas.map(l => ({ veiculo_id: l.veiculo_id, motorista_id: l.motorista_id, passageiros: l.passageiros, passageiro_ids: l.passageiro_ids || [] })) })
    : await fgEnviar('frota_aprovar_viagem', { p_viagem_id: v.id, p_veiculo_id: linhas[0].veiculo_id, p_motorista_id: linhas[0].motorista_id, ...extra })
  restaurar()
  if (!ok) return
  ap.folha.fechar()
  fmConfirmou(varias ? `Viagem aprovada com ${linhas.length} veículos.` : 'Viagem aprovada.')
  fgAtualizar()
}
