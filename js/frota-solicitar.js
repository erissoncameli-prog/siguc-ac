// Frota — Solicitar Viagem: o pedido (formulário) e "Minhas viagens" em colunas (js/lista-detalhe.js). Aberta a qualquer servidor.
// Quem autoriza o pedido é o banco (frota_solicitar_viagem, migration 235). Par obrigatório no app: js/frota-solicitante.js.

const FSO = { lista: [], tela: null, abas: null, livres: null }

const fsoDef = {
  campos: {
    quando: { titulo: 'Quando', valor: fvGrupo, opcoes: { andamento: { rotulo: 'Em andamento' }, futura: { rotulo: 'Próximas' }, passada: { rotulo: 'Passadas' } } },
    situacao: { titulo: 'Situação', valor: fvStatus, opcoes: Object.fromEntries(Object.entries(FV_STATUS_LABEL).map(([k, rotulo]) => [k, { rotulo }])), todos: 'Todas' },
  },
  marcas: {}, texto: v => [v.destino, v.cidade_origem, v.cidade_destino, v.finalidade, v.veiculo_placa, v.veiculo_modelo, v.motorista_nome].join(' '),
  // a mais perto primeiro; as passadas, da mais recente para trás
  ordenar: l => [...l].sort((a, b) => (fvGrupo(a) === 'passada' && fvGrupo(b) === 'passada' ? -1 : 1) * (Date.parse(a.data_saida_prevista) - Date.parse(b.data_saida_prevista))),
}
const FSO_NIVEL = { solicitada: 'alerta', aprovada: 'feito', em_andamento: 'info', concluida: 'neutro', recusada: 'erro' }
const fsoPorque = v => v.motivo_recusa || v.motivo_cancelamento || fvExplicacao(v)

async function fsoIniciar() {
  const p = await frmPagina(() => gerarLayout('Solicitar Viagem', 'frota-solicitar'), '', () =>
    frmAbasHTML('fso', 'O que ver', [{ id: 'pedir', rotulo: 'Pedir viagem', icone: 'plus' }, { id: 'minhas', rotulo: 'Minhas viagens', icone: 'list' }]))
  if (!p) return
  FSO.eu = p.usuario.id
  document.getElementById('fso-pedir').innerHTML = fsoFormHTML()
  const f = document.getElementById('f-pedido')
  f.addEventListener('submit', ev => { ev.preventDefault(); fsoEnviar() })
  f.addEventListener('input', ev => { if (['f-cidade-origem', 'f-cidade-destino'].includes(ev.target.id)) fsoCidades(); if (ev.target.id === 'f-passageiros') checarPassageiros() })
  f.addEventListener('change', ev => { if (['f-saida', 'f-retorno'].includes(ev.target.id)) fsoDatas() })
  fpRenderLista()

  FSO.tela = imtCriar({
    id: 'fso', ficha: 'fso-ficha', el: document.getElementById('fso-minhas'), chave: 'siguc_frota_solicitar_tela', eu: () => FSO.eu, def: fsoDef, lista: () => FSO.lista, vaziaInteira: true,
    agrupar: { quando: 'Quando', situacao: 'Situação' },
    textos: {
      lista: 'Minhas viagens', buscar: 'Buscar destino…', buscarRotulo: 'Buscar nas minhas viagens', detalhe: 'Detalhe da viagem', semFiltro: 'Nenhuma viagem com esses filtros.',
      vazia: () => 'Você ainda não pediu nenhuma viagem.', escolha: 'Escolha uma viagem na lista.', detalheVazio: '', naoAchou: 'Viagem não encontrada.',
    },
    linha: v => ({ titulo: frmViagem(v), meta: `${esc(frmPeriodo(v))}<br>${v.veiculo_placa ? `${esc(frmVeiculo(v))}${v.motorista_nome ? `, ${esc(v.motorista_nome)}` : ''}` : esc(v.finalidade || '')}`,
      sit: fvLabel(v), nivel: FSO_NIVEL[fvStatus(v)], extra: fvGrupo(v) === 'futura' ? `Sai ${esc(frmFalta(v.data_saida_prevista))}` : fvAtrasada(v) ? 'Sem chegada registrada' : '' }),
    buscar: id => ({ data: FSO.lista.find(v => v.id === id) || null }), cabeca: frmViagemCabeca, topo: fsoTopo, passo: fsoProximo, corpo: fsoCorpo, acao: fsoAcao, aoDesenhar: frotaAssinarFotos,
    aoAbrir: id => { if (FSO.abas.atual === 'minhas') frmEndereco({ item: id }) }, aoFechar: () => frmEndereco({ item: '' }),
  })
  FSO.abas = frmAbas(document.querySelector('.fade-in'), (id, perguntar) => {
    if (perguntar) return FSO.tela.podeDescartar()
    FSO.tela.mostrar(id === 'minhas')
    if (id === 'pedir') frmEndereco({ item: '' })
  })
  const q = frmLerEndereco()
  await FSO.abas.ir(q.ver || (q.item ? 'minhas' : 'pedir'))
  const lista = (id, l, titulo) => document.getElementById(id).insertAdjacentHTML('beforeend', (l || []).map(x => `<option value="${esc(x.id)}">${esc(titulo(x))}</option>`).join(''))
  await Promise.all([
    db.from('unidades_organizacionais').select('id,sigla,nome').eq('ativo', true).order('sigla').then(r => lista('f-setor', r.data, x => `${x.sigla} — ${x.nome}`)),
    db.from('unidades_conservacao').select('id,nome,codigo').eq('ativo', true).order('codigo').then(r => lista('f-uc', r.data, x => `${x.codigo} — ${x.nome}`)),
    fsoCarregar(q.item),
  ])
}

async function fsoCarregar(item) {
  const { data, error } = await frmTudo(() => db.from('vw_frota_viagens_detalhe').select('*').eq('solicitante_id', FSO.eu).order('data_saida_prevista', { ascending: false }).order('id'))
  if (error) { FSO.tela.erro(`As suas viagens não carregaram: ${esc(error.message)}`); return }
  FSO.lista = data
  const abertas = data.filter(v => fvGrupo(v) !== 'passada').length
  frmContar('fso-n-minhas', abertas, frmQtd(abertas, 'viagem em andamento ou próxima', 'viagens em andamento ou próximas'))
  FSO.tela.desenhar(item)
}

// ── Pedido ──────────────────────────────────────────────────────────
function fsoFormHTML() {
  const ob = '<span class="obrig" aria-hidden="true">*</span>', campo = (id, rotulo, html) => `<div class="form-group"><label class="form-label" for="${id}">${rotulo}</label>${html}</div>`
  return `<form id="f-pedido" class="card frm-pedido" novalidate>
      <fieldset><legend>Quem vai</legend>
        <div class="grid-2">${campo('f-setor', 'Setor solicitante', '<select class="form-control" id="f-setor"><option value="">Escolha…</option></select>')}
          ${campo('f-passageiros', 'Número de passageiros', '<input class="form-control" id="f-passageiros" type="number" inputmode="numeric" min="1" max="99" placeholder="1">')}</div>
        <p id="aviso-passageiros" class="frm-aviso alerta" hidden>Com mais de 4 passageiros, a viagem pode precisar de mais de um veículo.</p>
        ${fpFormHTML()}</fieldset>
      <fieldset><legend>Para onde</legend>
        <div class="grid-2">${campo('f-cidade-origem', `Cidade de origem ${ob}`, '<input class="form-control" id="f-cidade-origem" list="dl-cidades" value="Rio Branco" required>')}
          ${campo('f-cidade-destino', `Cidade de destino ${ob}`, '<input class="form-control" id="f-cidade-destino" list="dl-cidades" placeholder="Ex.: Cruzeiro do Sul" required>')}</div>
        ${fwDatalistCidades('dl-cidades')}
        ${campo('f-destino', `Local ou ponto de destino ${ob}`, '<input class="form-control" id="f-destino" placeholder="Ex.: sede da UC, endereço" required>')}
        ${campo('f-uc', 'Unidade de Conservação, se for o caso', '<select class="form-control" id="f-uc"><option value="">Nenhuma</option></select>')}
        ${campo('f-finalidade', `Motivo da viagem ${ob}`, '<textarea class="form-control" id="f-finalidade" rows="2" required></textarea>')}</fieldset>
      <fieldset><legend>Quando</legend>
        <div class="grid-2">${campo('f-saida', `Saída prevista ${ob}`, '<input class="form-control" id="f-saida" type="datetime-local" required>')}
          ${campo('f-retorno', `Volta prevista ${ob}`, '<input class="form-control" id="f-retorno" type="datetime-local" required>')}</div>
        <p id="aviso-disponibilidade" class="frm-aviso neutro" aria-live="polite" hidden></p>
        <p id="aviso-intermunicipal" class="frm-aviso info" hidden>Viagem entre municípios: o motorista sai do rodízio.</p>
        <div id="preview-escala" class="frm-vez" aria-live="polite" hidden></div></fieldset>
      <div class="frm-pedido-pe"><button type="submit" class="btn btn-primary" id="btn-solicitar">Enviar o pedido</button><span class="imt-nota">O setor de transporte responde. Você acompanha em Minhas viagens.</span></div>
    </form>`
}
const _fso = id => document.getElementById(id)
const fsoVal = id => _fso(id).value.trim()
const fsoPeriodo = () => { const de = fsoVal('f-saida'), ate = fsoVal('f-retorno'); return de && ate && new Date(ate) > new Date(de) ? { p_inicio: new Date(de).toISOString(), p_fim: new Date(ate).toISOString() } : null }
// Mesma regra do banco: sem acento, maiúscula nem espaço sobrando
const fsoCidade = s => imtNorm(s).replace(/\s+/g, ' ').trim()
const fsoEntreMunicipios = () => { const o = fsoCidade(fsoVal('f-cidade-origem')), d = fsoCidade(fsoVal('f-cidade-destino')); return !!o && !!d && o !== d }

// Nome esperado por js/frota-passageiros.js, que o chama ao mudar a lista de nomes
function checarPassageiros() { _fso('aviso-passageiros').hidden = (parseInt(fsoVal('f-passageiros'), 10) || 0) <= 4; fsoEscala() }
function fsoCidades() { _fso('aviso-intermunicipal').hidden = !fsoEntreMunicipios(); fsoEscala() }

async function fsoDatas() {
  fsoEscala()
  const aviso = _fso('aviso-disponibilidade'), quando = fsoPeriodo(), vez = FSO.vezDatas = (FSO.vezDatas || 0) + 1
  FSO.livres = null
  aviso.hidden = !quando
  if (!quando) return
  aviso.className = 'frm-aviso neutro'
  aviso.textContent = 'Vendo se há veículo livre…'
  const { data, error } = await db.rpc('frota_veiculos_disponiveis', quando)
  if (vez !== FSO.vezDatas) return     // a pessoa já mudou a data
  if (error) { aviso.hidden = true; return }
  FSO.livres = (data || []).length
  aviso.className = `frm-aviso ${FSO.livres ? 'ok' : 'erro'}`
  aviso.textContent = FSO.livres ? `${frmQtd(FSO.livres, 'veículo livre', 'veículos livres')} nesse período.` : 'Nenhum veículo livre nesse período. Você pode pedir mesmo assim, mas a resposta pode demorar.'
}

// Motorista da vez: só informa. Quem confirma é o setor de transporte, na aprovação.
let _fsoEspera = null
function fsoEscala() { clearTimeout(_fsoEspera); _fsoEspera = setTimeout(_fsoEscala, 400) }
async function _fsoEscala() {
  const cx = _fso('preview-escala'), quando = fsoPeriodo(), vez = FSO.vezEscala = (FSO.vezEscala || 0) + 1
  if (!quando || !fsoEntreMunicipios()) { cx.hidden = true; return }
  const { data, error } = await db.rpc('frota_sugerir_motorista_escala', { p_cidade_origem: fsoVal('f-cidade-origem'), p_cidade_destino: fsoVal('f-cidade-destino'), ...quando, p_passageiros: parseInt(fsoVal('f-passageiros'), 10) || null })
  if (vez !== FSO.vezEscala) return
  const l = error ? [] : (data || []).filter(x => x.sugerido)
  cx.hidden = false
  cx.innerHTML = l.length ? `<p class="frm-nota-1">${l.length > 1 ? `A viagem deve precisar de ${l.length} veículos. Motoristas da vez:` : 'Motorista da vez:'}</p>
      ${l.map(x => `<div class="frm-vez-quem">${typeof fwAvatarMotorista === 'function' ? fwAvatarMotorista(x.foto_url, x.nome, 40) : ''}<strong>${esc(x.nome)}</strong></div>`).join('')}<p class="imt-nota">O setor de transporte confirma na aprovação.</p>`
    : 'O setor de transporte escolhe o motorista na aprovação.'
  frotaAssinarFotos(cx)
}

async function fsoEnviar() {
  const falta = [['f-cidade-origem', 'a cidade de origem'], ['f-cidade-destino', 'a cidade de destino'], ['f-destino', 'o local de destino'], ['f-finalidade', 'o motivo da viagem'], ['f-saida', 'a saída'], ['f-retorno', 'a volta']].find(([id]) => !fsoVal(id))
  if (falta) { toast(`Preencha ${falta[1]}.`, 'warning'); _fso(falta[0]).focus(); return }
  const quando = fsoPeriodo()
  if (!quando) { toast('A volta precisa ser depois da saída.', 'warning'); _fso('f-retorno').focus(); return }
  if (FSO.livres === 0 && !await sigucConfirmar({ titulo: 'Nenhum veículo livre', texto: 'Não há veículo livre nesse período. O setor de transporte ainda pode remanejar, mas a resposta pode demorar.', ok: 'Pedir mesmo assim' })) return
  const pax = fpPayload()
  let nova
  if (!await frmGravar(_fso('btn-solicitar'), async () => {
    const r = await db.rpc('frota_solicitar_viagem', {
      p_setor_id: fsoVal('f-setor') || null, p_cidade_origem: fsoVal('f-cidade-origem'), p_cidade_destino: fsoVal('f-cidade-destino'), p_destino: fsoVal('f-destino'), p_uc_destino_id: fsoVal('f-uc') || null,
      p_finalidade: fsoVal('f-finalidade'), p_passageiros: parseInt(fsoVal('f-passageiros'), 10) || pax.length || null, p_saida: quando.p_inicio, p_retorno: quando.p_fim, p_lista_pax: pax })
    nova = r.data
    return r
  }, 'Pedido enviado ao setor de transporte.')) return
  fsoPreencher({})
  await FSO.abas.ir('minhas')
  await fsoCarregar(nova && nova.id)
}
// Limpa o formulário ou copia uma viagem. As datas ficam em branco: repetir é o mesmo roteiro em outro período.
function fsoPreencher(v) {
  const por = { 'f-setor': v.setor_solicitante_id, 'f-passageiros': v.passageiros, 'f-cidade-origem': v.cidade_origem || 'Rio Branco', 'f-cidade-destino': v.cidade_destino, 'f-destino': v.destino, 'f-uc': v.uc_destino_id, 'f-finalidade': v.finalidade, 'f-saida': '', 'f-retorno': '' }
  if (v.id) fpDefinirLista(fpDaViagem(v)); else fpLimpar()
  for (const [id, x] of Object.entries(por)) _fso(id).value = x ?? ''
  checarPassageiros(); fsoCidades(); fsoDatas()
}

// ── Minhas viagens ──────────────────────────────────────────────────
const FSO_ETAPAS = [['solicitada', 'Pedida', 'criado_em'], ['aprovada', 'Aprovada', 'aprovado_em'], ['em_andamento', 'Saiu', 'checkout_em'], ['concluida', 'Chegou', 'checkin_em']]
function fsoTopo(v) {
  const st = fvStatus(v), onde = FSO_ETAPAS.findIndex(e => e[0] === st)
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(frmViagem(v))}</h4><p class="imt-meta">${esc(frmPeriodo(v))}</p>
    ${onde < 0 ? `<p class="imt-det-sit imt-${FSO_NIVEL[st] || 'neutro'}">${esc(fvLabel(v))}</p>${fsoPorque(v) ? `<p class="imt-desc">${esc(fsoPorque(v))}</p>` : ''}`
      : `<ol class="frm-anda" aria-label="Andamento">${FSO_ETAPAS.map(([, nome, em], i) => `<li class="${i <= onde ? 'feita' : ''}"${i === onde ? ' aria-current="step"' : ''}>${nome}${v[em] ? `<span>${esc(formatDataHora(v[em]))}</span>` : ''}</li>`).join('')}</ol>`}</header>`
}
function fsoProximo(v) {
  const st = fvStatus(v), falar = frmWhats(v.motorista_telefone) ? { acao: 'falar', rotulo: 'Falar com o motorista' } : {}
  if (st === 'solicitada') return { texto: 'O setor de transporte ainda não respondeu. Você recebe um aviso quando ele responder.' }
  if (st === 'aprovada') return { texto: `Aprovada. Sai ${frmFalta(v.data_saida_prevista)}${v.motorista_nome ? `, com ${v.motorista_nome}` : ''}.`, ...falar }
  if (st === 'em_andamento') return { texto: `Na estrada. A volta está prevista para ${frmFalta(v.data_retorno_prevista)}.`, ...falar }
  return { texto: 'Precisa ir de novo? O pedido abre preenchido, só faltam as datas.', acao: 'repetir', rotulo: 'Pedir de novo' }
}
function fsoCorpo(v) {
  const st = fvStatus(v), aberta = ['solicitada', 'aprovada', 'em_andamento'].includes(st)
  const outras = (aberta ? '<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="repetir">Pedir de novo</button>' : '') + (['solicitada', 'aprovada'].includes(st) ? '<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="cancelar">Cancelar a viagem</button>' : '')
  return frmAvaria(v)
    + (v.veiculo_id || v.motorista_id ? imtSec('Veículo e motorista', imtDl([['Veículo', esc(frmVeiculo(v))], ['Motorista', esc(v.motorista_nome || '')], ['Telefone', frmTelefone(v.motorista_telefone)]])) : '')
    + frmTrajeto(v) + imtSec('Pedido', imtDl([['Motivo', esc(v.finalidade || '')], ['Pessoas', v.passageiros ? String(v.passageiros) : '']]) + fpResumoHTML(v))
    + frmRegistros(v) + (outras ? imtSec('Outras ações', `<div class="imt-docs frm-nota-1">${outras}</div>`) : '')
}
async function fsoAcao(acao, v) {
  if (acao === 'falar') { window.open(frmWhats(v.motorista_telefone), '_blank', 'noopener'); return }
  if (acao === 'repetir') {
    if ((fsoVal('f-destino') || fsoVal('f-finalidade')) && !await sigucConfirmar({ titulo: 'Trocar o pedido aberto?', texto: 'Há um pedido começado que ainda não foi enviado. Ele será trocado pelos dados desta viagem.', ok: 'Trocar' })) return
    if (await FSO.abas.ir('pedir') === false) return
    FSO.tela.fechar()
    fsoPreencher(v)
    _fso('f-saida').focus()
    toast('Dados copiados. Escolha as novas datas.', 'info')
    return
  }
  const j = FSO.tela.formulario('Cancelar a viagem', `${frmRot('fso-motivo', 'Motivo', true)}<textarea class="form-control" id="fso-motivo" rows="3"></textarea><p class="imt-nota">O veículo fica livre para outra pessoa.</p>`, 'Cancelar a viagem', true)
  j.el.querySelector('[data-imt="cancelar-form"]').textContent = 'Voltar'
  j.ok.addEventListener('click', async () => {
    if (!await frmGravar(j.ok, () => db.rpc('frota_cancelar_viagem', { p_viagem_id: v.id, p_motivo: j.el.querySelector('#fso-motivo').value.trim() || null }), 'Viagem cancelada.')) return
    j.fechar()
    fsoCarregar(v.id)
  })
}
