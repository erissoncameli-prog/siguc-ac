// ── App Frota — quem pede viagem: Início, Viagens e o pedido em etapas ──────────────────────
// Par de mesa: pages/frota-solicitar.html. Regra, campo ou RPC nova entra nos dois.

let _setores = [], _ucs = [], _fsSalvo = false

async function fsCarregarGuardado() {
  const g = await fmGuardado('solicitante_cache')
  _fsSalvo = !!g
  _minhasViagens = g?.viagens || []; _setores = g?.setores || []; _ucs = g?.ucs || []
  fmSelo('viagens', fvAtivas(_minhasViagens))
  return !!g
}
async function fsAtualizar() {
  const [viagens, setores, ucs] = await Promise.all([
    fmBuscar(() => db.from('vw_frota_viagens_detalhe').select('*').eq('solicitante_id', _usuario.id).order('data_saida_prevista', { ascending: false }).limit(50)),
    fmBuscar(() => db.from('unidades_organizacionais').select('id,sigla,nome').eq('ativo', true).order('sigla')),
    fmBuscar(() => db.from('unidades_conservacao').select('id,nome,codigo').eq('ativo', true).order('codigo')),
  ])
  if (setores) _setores = setores
  if (ucs) _ucs = ucs
  if (viagens) {
    _minhasViagens = viagens; _fsSalvo = true
    fmGuardar('solicitante_cache', { viagens: viagens.map(_fmSemSaude), setores: _setores, ucs: _ucs })
    fmSincronizarLembretesLocais(_minhasViagens, 'solicitante')
  }
  if (_modoAtivo !== 'solicitante') return
  fmSelo('viagens', fvAtivas(_minhasViagens))
  if (_ped) pedPreencherListas()
  fmRepintar()
}

const FS_ESTADO = { solicitada: ['Esperando resposta', 'aviso'], aprovada: ['Aprovada', 'boa'], em_andamento: ['Em viagem', 'boa'], concluida: ['Feita', ''], recusada: ['Recusada', 'erro'], cancelada: ['Cancelada', ''], nao_realizada: ['Não aconteceu', ''] }
function fsLinha(v) {
  const [nome, cls] = FS_ESTADO[fvStatus(v)] || ['', '']
  const cidade = v.cidade_destino && !String(v.destino || '').includes(v.cidade_destino) ? esc(v.cidade_destino) : ''
  return fmLn({ dia: v.data_saida_prevista, titulo: esc(v.destino), acao: `fsDetalhe('${v.id}')`,
    sub: fmSub([fvGrupo(v) === 'passada' ? '' : fcpHora(v.data_saida_prevista), cidade].filter(Boolean).join(', ')) + fmSub(nome, cls) })
}

function renderFsInicio() {
  const g = fvAgrupar(_minhasViagens), v = g.andamento[0] || g.futura[0], depois = [...g.andamento, ...g.futura].slice(1, 4), st = v && fvStatus(v)
  const quando = v && (st === 'em_andamento' ? `Volta ${fcpQuando(v.data_retorno_prevista)}` : `Sai ${fcpQuando(v.data_saida_prevista)}`)
  const mudou = fmPintar(`
    <section class="fin-heroi" aria-label="Próxima viagem">
      ${fmHeroiTopo(`${fmSaudacao()}, ${esc(fmPrimeiroNome(fmMeuNome()))}`)}
      ${v ? `
        ${v.veiculo_placa ? `<div class="fin-veic">${placaHTML(v.veiculo_placa)}<span class="fin-quem"><b>${esc(v.motorista_nome || '')}</b>${esc(v.veiculo_modelo || '')}</span></div>` : ''}
        <h1>${esc(v.destino)}</h1><p>${esc(quando)}</p>
        <p class="${st === 'solicitada' ? 'atrasada' : ''}">${{ solicitada: 'Esperando a resposta do setor de transporte', aprovada: 'Aprovada', em_andamento: 'Em viagem' }[st]}</p>
        <button type="button" class="fca-pri" onclick="fsDetalhe('${v.id}')">Ver a viagem</button>
        <button type="button" class="fin-mais" data-guia="pedir" onclick="pedAbrir()">Pedir outra viagem</button>`
      : `<h1>Para onde você precisa ir?</h1>
        <p>${fmSemRede() && !_fsSalvo ? 'Sem sinal para buscar suas viagens.' : 'O pedido vai para o setor de transporte, que escolhe o veículo e o motorista.'}</p>
        <button type="button" class="fca-pri" data-guia="pedir" onclick="pedAbrir()">Pedir viagem</button>`}
    </section>
    <div class="fin-corpo">
      ${depois.length ? fmTL('Depois desta') + depois.map(fsLinha).join('') : ''}
      ${g.passada.length ? fmTL('Últimas') + g.passada.slice(0, 3).map(fsLinha).join('') : ''}
    </div>`)
  if (mudou) fmPintarAvatar()
}

let _fsLimite = 10
function renderFsViagens() {
  const g = fvAgrupar(_minhasViagens), falta = g.passada.length - _fsLimite
  fmPintar(`${fmTitulo('Viagens')}<div class="fcs-corpo">
    ${!_minhasViagens.length ? `<div class="fin-vazio">Você ainda não pediu nenhuma viagem.<button type="button" class="fca-pri" onclick="pedAbrir()">Pedir viagem</button></div>` : ''}
    ${g.andamento.length ? fmTL('Em viagem') + g.andamento.map(fsLinha).join('') : ''}
    ${g.futura.length ? fmTL('Próximas') + g.futura.map(fsLinha).join('') : ''}
    ${g.passada.length ? fmTL('Passadas') + g.passada.slice(0, _fsLimite).map(fsLinha).join('') : ''}
    ${falta > 0 ? `<button type="button" class="fcs-mais" onclick="_fsLimite += 20; renderFsViagens()">Ver mais (faltam ${falta})</button>` : ''}</div>`)
}

const fsMapa = (lat, lng) => lat == null || lng == null ? '' : `<br><a href="https://www.google.com/maps?q=${lat},${lng}" target="_blank" rel="noopener">Ver no mapa</a>`
function fsDetalhe(id) {
  const v = _minhasViagens.find(x => x.id === id)
  if (!v) return
  const st = fvStatus(v), parou = ['recusada', 'cancelada', 'nao_realizada'].includes(st), onde = ['solicitada', 'aprovada', 'em_andamento', 'concluida'].indexOf(st)
  const passos = [['Pedida', v.criado_em, ''], ['Aprovada', v.aprovado_em, ''],
    ['Saiu', v.checkout_em, fvRecebidoDepois(v.checkout_em, v.checkout_recebido_em) + fsMapa(v.lat_saida, v.lng_saida)],
    ['Chegou', v.checkin_em, fvRecebidoDepois(v.checkin_em, v.checkin_recebido_em) + fsMapa(v.lat_chegada, v.lng_chegada)]]
  const motivo = { recusada: v.motivo_recusa, cancelada: v.motivo_cancelamento, nao_realizada: fvExplicacao(v) }[st]
  fmFolha({
    titulo: v.destino,
    corpo: (parou ? `<p class="fm-nota ${st === 'recusada' ? 'erro' : ''}"><b>${esc(FS_ESTADO[st][0])}</b>${motivo ? `<br>${esc(motivo)}` : ''}</p>`
      : `<ol class="fcs-anda">${passos.map(([n, em, extra], i) => `<li class="${i <= onde ? 'feita' : ''}">${n}${em ? `<span>${fcpQuando(em)}${extra}</span>` : ''}</li>`).join('')}</ol>`)
      + [fmDet('Motorista', v.motorista_nome ? `${esc(v.motorista_nome)}${v.motorista_telefone ? `<br>${fmLinkWhatsapp(v.motorista_telefone)}` : ''}` : ''),
        fmDet('Veículo', v.veiculo_placa ? `${esc(v.veiculo_modelo || '')} (${esc(v.veiculo_placa)})` : ''),
        fmDet('Trajeto', v.cidade_destino ? `${esc(v.cidade_origem || 'Rio Branco')} até ${esc(v.cidade_destino)}` : ''),
        fmDet('Saída', fcpQuando(v.data_saida_prevista)), fmDet('Retorno', fcpQuando(v.data_retorno_prevista)), fmDet('Motivo', esc(v.finalidade || '')),
        fmDet('Passageiros', fpDaViagem(v).length ? fpResumoHTML(v) : v.passageiros ? String(v.passageiros) : ''), fmDet('Avaria', esc(v.avarias || ''))].join(''),
    botoes: `${['solicitada', 'aprovada'].includes(st) ? '<button class="btn btn-secondary" data-a="cancelar">Cancelar viagem</button>' : ''}<button class="btn btn-${st === 'solicitada' || st === 'aprovada' ? 'secondary' : 'primary'}" data-a="repetir">Pedir de novo</button>`,
    aoTocar: (a, { fechar }) => { if (a === 'repetir') { fechar(); pedAbrir(v) } else if (a === 'cancelar') fsCancelar(v, fechar) },
  })
}
async function fsCancelar(v, fechar) {
  const motivo = await fmEscrever({ titulo: 'Cancelar a viagem?', texto: `${v.destino}, ${fcpQuando(v.data_saida_prevista)}. O veículo fica livre para outra pessoa.`, rotulo: 'Motivo (se quiser)', ok: 'Cancelar viagem', perigo: true })
  if (motivo === null) return
  try {
    const { error } = await _fComLimite(db.rpc('frota_cancelar_viagem', { p_viagem_id: v.id, p_motivo: motivo || null }), 20e3)
    if (error) throw error
    fechar(); fmConfirmou('Viagem cancelada.'); await fsAtualizar()
  } catch (e) { toast(fcpErroDeRede(e) ? 'Sem sinal. A viagem não foi cancelada.' : e.message || 'Não deu para cancelar.', 'error') }
}

// ═══ Pedido em etapas: onde → quando → quem → conferir ═════════════════════════════════════════
// Os quatro passos ficam na tela e só um aparece: os campos, o rascunho e js/frota-passageiros.js não percebem a troca.
let _ped = null, _rascPed = null, _ultimaChecagemDisponivel = null
const PED_TITULO = ['Para onde', 'Quando', 'Quem vai', 'Conferir e pedir']
const PED_CAMPOS = ['f-setor', 'f-cidade-origem', 'f-cidade-destino', 'f-destino', 'f-uc', 'f-finalidade', 'f-saida', 'f-retorno', 'f-passageiros']

async function pedAbrir(copia) {
  if (_ped) return
  _ped = { i: 0 }; _ultimaChecagemDisponivel = null
  fmTirarAviso()
  const el = document.createElement('div')
  el.id = 'fm-pedido'; el.className = 'fet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Pedir viagem')
  el.innerHTML = `<div class="fm-rede" hidden></div><div class="fet-tela">
    <header class="fet-bar"><button type="button" onclick="pedVoltar()" aria-label="Voltar">${bico('chevron-left')}</button><h1 tabindex="-1"></h1></header>
    <div class="fet-pas">${PED_TITULO.map(() => '<i></i>').join('')}</div>
    <div class="fet-rol">
      <p class="fm-nota" id="ped-rascunho" hidden>Continuando de onde você parou. <button type="button" onclick="pedLimpar()">Começar de novo</button></p>
      <section data-passo="0">
        <label class="fm-campo">Cidade de destino<input id="f-cidade-destino" list="dl-cidades" autocomplete="off" placeholder="Ex.: Cruzeiro do Sul"></label>
        <label class="fm-campo">Lugar<input id="f-destino" autocomplete="off" placeholder="Ex.: Sede da UC, endereço, comunidade"></label>
        <label class="fm-campo">Unidade de Conservação (se for em uma)<select id="f-uc"></select></label>
        <label class="fm-campo">Saindo de<input id="f-cidade-origem" list="dl-cidades" autocomplete="off" value="Rio Branco"></label>${fwDatalistCidades('dl-cidades')}
        <label class="fm-campo">O que vai ser feito<textarea id="f-finalidade" rows="3" placeholder="Quem aprova decide por aqui"></textarea></label>
      </section>
      <section data-passo="1">
        <label class="fm-campo">Saída<input id="f-saida" type="datetime-local"></label>
        <label class="fm-campo">Retorno<input id="f-retorno" type="datetime-local"></label>
        <p class="fm-nota" id="aviso-disponibilidade" role="status" hidden></p>
      </section>
      <section data-passo="2">
        <label class="fm-campo">Quantas pessoas vão<input id="f-passageiros" inputmode="numeric" autocomplete="off" placeholder="1"></label>
        <p class="fm-nota aviso" id="aviso-passageiros" hidden>Com mais de 4 pessoas, o setor de transporte pode precisar de mais de um veículo.</p>
        ${fpFormHTML({ compacto: true })}
        <label class="fm-campo">Setor que pede<select id="f-setor"></select></label>
      </section>
      <section data-passo="3"><div id="ped-resumo"></div><div id="preview-escala"></div></section>
    </div><footer class="fet-pe"><button type="button" class="fca-pri" id="btn-solicitar" onclick="pedSeguir()">Continuar</button></footer></div>`
  document.body.appendChild(el)
  document.body.classList.add('fet-aberta')
  pedPreencherListas(); fpLimpar()
  _rascPed = fmRascunhoLigar(el, () => 'pedido', PED_CAMPOS, { ler: () => ({ pax: fpLista() }), aplicar: x => { fpDefinirLista(x.pax); return !!x.pax?.length } })
  el.querySelector('#f-passageiros').addEventListener('input', checarPassageiros)
  ;['f-saida', 'f-retorno'].forEach(id => el.querySelector('#' + id).addEventListener('change', checarDisponibilidade))
  if (copia && copia.id) {
    // Cópia de uma viagem antiga: tudo, menos as datas.
    const por = { 'f-setor': copia.setor_solicitante_id, 'f-cidade-origem': copia.cidade_origem || 'Rio Branco', 'f-cidade-destino': copia.cidade_destino, 'f-destino': copia.destino, 'f-uc': copia.uc_destino_id, 'f-finalidade': copia.finalidade, 'f-passageiros': copia.passageiros }
    Object.entries(por).forEach(([id, x]) => { document.getElementById(id).value = x || '' })
    fpDefinirLista(fpDaViagem(copia))
  } else document.getElementById('ped-rascunho').hidden = !await _rascPed.restaurar()
  if (!_ped) return
  checarPassageiros(); checarDisponibilidade()
  fmMostrarRede(); fmCorTopo(); pedDesenhar('avancar')
}
function pedPreencherListas() {
  const por = (id, itens, texto) => {
    const el = document.getElementById(id)
    if (!el) return
    const antes = el.value
    el.innerHTML = '<option value="">Escolha, se quiser</option>' + itens.map(x => `<option value="${x.id}">${esc(texto(x))}</option>`).join('')
    el.value = antes
  }
  por('f-uc', _ucs, u => u.nome); por('f-setor', _setores, s => `${s.sigla}, ${s.nome}`)
}
function pedFechar() {
  _ped = null
  document.getElementById('fm-pedido')?.remove()
  document.body.classList.remove('fet-aberta')
  fmCorTopo()
}
async function pedLimpar() { await _rascPed.apagar(); pedFechar(); pedAbrir() }
function pedVoltar() {
  if (!_ped || _ped.enviando) return
  if (_ped.i === 0) { _rascPed.salvar(); pedFechar(); return }
  _ped.i--; pedDesenhar('voltar')
}
function pedDesenhar(sentido) {
  const el = document.getElementById('fm-pedido'), tela = el.querySelector('.fet-tela'), i = _ped.i
  el.querySelectorAll('[data-passo]').forEach(s => { s.hidden = +s.dataset.passo !== i })
  el.querySelectorAll('.fet-pas i').forEach((x, n) => x.classList.toggle('on', n <= i))
  el.querySelector('h1').textContent = PED_TITULO[i]
  el.querySelector('.fet-pas').setAttribute('aria-label', `Etapa ${i + 1} de ${PED_TITULO.length}`)
  el.querySelector('.fet-rol').scrollTop = 0
  document.getElementById('btn-solicitar').textContent = i === 3 ? 'Pedir viagem' : 'Continuar'
  if (i === 3) { document.getElementById('ped-resumo').innerHTML = pedResumoHTML(); atualizarPreviewEscala() }
  tela.className = 'fet-tela'; void tela.offsetWidth; tela.classList.add(sentido)
  el.querySelector('h1').focus({ preventScroll: true })
}
const pedVal = id => document.getElementById(id).value.trim()

const PED_FALTA = [
  () => !pedVal('f-cidade-destino') ? ['Diga a cidade de destino.', 'f-cidade-destino'] : !pedVal('f-destino') ? ['Diga o lugar.', 'f-destino'] : !pedVal('f-cidade-origem') ? ['Diga de onde a viagem sai.', 'f-cidade-origem'] : !pedVal('f-finalidade') ? ['Conte o que vai ser feito.', 'f-finalidade'] : null,
  () => !pedVal('f-saida') ? ['Escolha o dia e a hora da saída.', 'f-saida'] : !pedVal('f-retorno') ? ['Escolha o dia e a hora do retorno.', 'f-retorno'] : new Date(pedVal('f-retorno')) <= new Date(pedVal('f-saida')) ? ['O retorno precisa ser depois da saída.', 'f-retorno'] : null,
  // Nome digitado e não adicionado: sem este aviso o passageiro ficava de fora.
  () => document.getElementById('fp-nome').value.trim().length > 1 ? ['Toque em Adicionar passageiro ou apague o nome.', 'fp-nome'] : null,
  () => null,
]
function pedSeguir() {
  const falta = PED_FALTA[_ped.i]()
  if (falta) { toast(falta[0], 'error'); document.getElementById(falta[1]).focus(); return }
  if (_ped.i === 3) return solicitar()
  _ped.i++; _rascPed.salvar(); pedDesenhar('avancar')
}
function pedResumoHTML() {
  const pax = fpLista(), n = parseInt(pedVal('f-passageiros')) || pax.length
  return `<div class="fet-via"><h2>${esc(pedVal('f-destino'))}</h2></div>
    ${[fmDet('Trajeto', `${esc(pedVal('f-cidade-origem'))} até ${esc(pedVal('f-cidade-destino'))}`), fmDet('Saída', fcpQuando(pedVal('f-saida'))), fmDet('Retorno', fcpQuando(pedVal('f-retorno'))), fmDet('Motivo', esc(pedVal('f-finalidade'))),
    fmDet('Pessoas', pax.length ? fpResumoHTML({ passageiros_lista: pax }) + (n > pax.length ? `Mais ${n - pax.length} sem nome` : '') : n ? String(n) : 'Não informado')].join('')}`
}

function checarPassageiros() {
  const el = document.getElementById('aviso-passageiros')
  if (el) el.hidden = !((parseInt(pedVal('f-passageiros')) || 0) > 4)
}
// Mesma regra do banco: sem acento, caixa nem espaço dobrado.
const normCidade = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()

async function checarDisponibilidade() {
  const saida = pedVal('f-saida'), retorno = pedVal('f-retorno'), el = document.getElementById('aviso-disponibilidade')
  _ultimaChecagemDisponivel = null
  if (!saida || !retorno || new Date(retorno) <= new Date(saida)) { el.hidden = true; return }
  el.hidden = false; el.className = 'fm-nota'; el.textContent = 'Vendo se há veículo livre.'
  const livres = await fmBuscar(() => db.rpc('frota_veiculos_disponiveis', { p_inicio: new Date(saida).toISOString(), p_fim: new Date(retorno).toISOString() }), 10e3)
  if (!_ped || pedVal('f-saida') !== saida || pedVal('f-retorno') !== retorno) return
  if (!livres) { el.hidden = true; return }
  _ultimaChecagemDisponivel = livres.length
  el.className = `fm-nota ${livres.length ? '' : 'aviso'}`
  el.textContent = livres.length ? `${fmPlural(livres.length, 'veículo livre', 'veículos livres')} nesses dias.` : 'Nenhum veículo livre nesses dias. O setor de transporte ainda pode remanejar, mas a resposta pode demorar.'
}

// Motorista da vez, só para viagem entre cidades. É informação: quem escala é a gestão, na aprovação.
async function atualizarPreviewEscala() {
  const box = document.getElementById('preview-escala'), origem = pedVal('f-cidade-origem'), destino = pedVal('f-cidade-destino')
  box.innerHTML = ''
  if (normCidade(origem) === normCidade(destino)) return
  const lista = await fmBuscar(() => db.rpc('frota_sugerir_motorista_escala', { p_cidade_origem: origem, p_cidade_destino: destino,
    p_inicio: new Date(pedVal('f-saida')).toISOString(), p_fim: new Date(pedVal('f-retorno')).toISOString(), p_passageiros: parseInt(pedVal('f-passageiros')) || null }), 10e3)
  const vez = (lista || []).filter(x => x.sugerido)
  if (!_ped || !vez.length) return
  box.innerHTML = `${fmTL(vez.length > 1 ? 'Motoristas da vez' : 'Motorista da vez')}${vez.map(x => `<div class="fin-ln">${fwAvatarMotorista(x.foto_url, x.nome, 48)}<span class="fin-m"><b>${esc(x.nome)}</b><span>O setor de transporte confirma na resposta</span></span></div>`).join('')}`
  frotaAssinarFotos(box)
}

async function solicitar() {
  if (_ultimaChecagemDisponivel === 0 && !await fmPerguntar({ titulo: 'Nenhum veículo livre', ok: 'Pedir assim mesmo', texto: 'Não há veículo livre nesses dias. O setor de transporte ainda pode remanejar.' })) return
  if (!_ped) return
  const pax = fpPayload()
  _ped.enviando = true
  const restaurar = btnEspera(document.getElementById('btn-solicitar'))
  try {
    if (!db || !navigator.onLine) throw new Error('offline')
    // Viagem e passageiros numa transação só (RPC da migration 235).
    const { error } = await _fComLimite(db.rpc('frota_solicitar_viagem', {
      p_setor_id: pedVal('f-setor') || null, p_cidade_origem: pedVal('f-cidade-origem'), p_cidade_destino: pedVal('f-cidade-destino'), p_destino: pedVal('f-destino'),
      p_uc_destino_id: pedVal('f-uc') || null, p_finalidade: pedVal('f-finalidade'), p_passageiros: parseInt(pedVal('f-passageiros')) || pax.length || null,
      p_saida: new Date(pedVal('f-saida')).toISOString(), p_retorno: new Date(pedVal('f-retorno')).toISOString(), p_lista_pax: pax,
    }), 25e3)
    if (error) throw error
  } catch (e) {
    restaurar(); _ped.enviando = false; _rascPed.salvar()
    // Prazo estourado não diz se chegou: pedir de novo às cegas criaria dois pedidos.
    toast(e.code === 'PRAZO' ? 'A internet está lenta e não sabemos se o pedido chegou. Veja em Viagens antes de pedir de novo.' : fcpErroDeRede(e) ? 'Sem sinal. O pedido ficou guardado: envie quando a internet voltar.' : e.message || 'Não deu para enviar o pedido.', 'error')
    return
  }
  await _rascPed.apagar()
  pedFechar(); fpLimpar()
  fmConfirmou('Pedido enviado. A resposta chega em Avisos.')
  await fsAtualizar()
  fmAba('viagens')
}
