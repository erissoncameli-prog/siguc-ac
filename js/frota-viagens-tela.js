// Frota — Agenda de Viagens: lista em colunas (js/lista-detalhe.js), aprovação na própria ficha (js/frota-viagens-aprovar.js) e a
// linha do tempo (js/frota-viagens-linha.js). Situação e tempo da viagem vêm só de js/frota-viagens-status.js.
// Par obrigatório no app: js/frota-gestor.js (aprovar e recusar).

const FVG = { lista: [], veiculos: [], motoristas: [], tela: null, abas: null }

const FVG_PASSOS = {
  atrasada:  { rotulo: 'Sem chegada registrada', curto: 'Sem chegada',  dica: 'Já deviam ter voltado', urgente: true },
  aprovar:   { rotulo: 'Para aprovar',           curto: 'Para aprovar', dica: 'Escolha veículo e motorista' },
  estrada:   { rotulo: 'Na estrada',             curto: 'Na estrada',   dica: 'Saíram e ainda não voltaram' },
  sair:      { rotulo: 'Vão sair',               curto: 'Vão sair',     dica: 'Aprovadas' },
  concluida: { rotulo: 'Concluídas',             curto: 'Concluídas' },
  nao:       { rotulo: 'Não aconteceram',        curto: 'Não aconteceram' },
}
function fvgPasso(v) {
  if (fvAtrasada(v)) return 'atrasada'
  return { solicitada: 'aprovar', aprovada: 'sair', em_andamento: 'estrada', concluida: 'concluida' }[fvStatus(v)] || 'nao'
}
const FVG_NIVEL = { atrasada: 'erro', aprovar: 'alerta', estrada: 'info', sair: 'info', concluida: 'feito', nao: 'neutro' }

// As outras partes da mesma viagem, quando ela foi dividida em mais de um veículo
const fvgPartes = v => FVG.lista.filter(x => x.id !== v.id && (x.viagem_pai_id || x.id) === (v.viagem_pai_id || v.id))

const fvgDef = {
  campos: {
    passo: { titulo: 'O que fazer', valor: fvgPasso, opcoes: FVG_PASSOS },
    quando: { titulo: 'Quando', valor: fvGrupo, opcoes: Object.fromEntries(Object.entries(FV_GRUPO_LABEL).map(([k, rotulo]) => [k, { rotulo }])), soAgrupar: true },
    situacao: { titulo: 'Situação', valor: fvStatus, opcoes: Object.fromEntries(Object.entries(FV_STATUS_LABEL).map(([k, rotulo]) => [k, { rotulo }])), todos: 'Todas' },
    setor: { titulo: 'Setor', valor: v => v.setor_solicitante_id, nome: v => v.setor_sigla || v.setor_nome || 'Setor', todos: 'Todos' },
    veiculo: { titulo: 'Veículo', valor: v => v.veiculo_id, nome: frmVeiculo, sem: 'Sem veículo ainda', todos: 'Todos' },
    motorista: { titulo: 'Motorista', valor: v => v.motorista_id, nome: v => v.motorista_nome || 'Sem nome', sem: 'Sem motorista ainda', todos: 'Todos' },
  },
  marcas: {
    avaria: { rotulo: 'Voltaram com avaria', vale: v => !!v.avarias },
    dividida: { rotulo: 'Em mais de um veículo', vale: v => !!v.viagem_pai_id || fvgPartes(v).length > 0 },
  },
  texto: v => [v.destino, v.cidade_origem, v.cidade_destino, v.finalidade, v.solicitante_nome, v.setor_sigla, v.veiculo_placa, v.veiculo_modelo, v.motorista_nome, fpTextoPassageiros(v)].join(' '),
  antiga: v => fvGrupo(v) === 'passada' && Date.now() - Date.parse(v.data_retorno_prevista) > 30 * 864e5,
  // a que sai antes vem primeiro; as passadas, da mais recente para trás
  ordenar: l => [...l].sort((a, b) => (fvGrupo(a) === 'passada' && fvGrupo(b) === 'passada' ? -1 : 1) * (Date.parse(a.data_saida_prevista) - Date.parse(b.data_saida_prevista))),
}

async function fvgIniciar() {
  const p = await frmPagina(() => gerarLayout('Frota — Agenda de Viagens', 'frota-viagens'), 'editar', () =>
    frmAbasHTML('fvg', 'O que ver', [{ id: 'lista', rotulo: 'Viagens', icone: 'list' }, { id: 'linha', rotulo: 'Linha do tempo', icone: 'bar-chart' }]))
  if (!p) return
  const T = FVG.tela = imtCriar({
    id: 'fvg', ficha: 'fvg-ficha', el: document.getElementById('fvg-lista'), acoes: document.getElementById('fvg-acoes'), chave: 'siguc_frota_viagens_tela', eu: () => p.usuario.id,
    def: fvgDef, lista: () => FVG.lista, vaziaInteira: true, agrupar: { passo: 'O que fazer', quando: 'Quando', veiculo: 'Veículo', motorista: 'Motorista' },
    textos: {
      lista: 'Lista de viagens', buscar: 'Buscar destino, pessoa ou placa…', buscarRotulo: 'Buscar viagem', detalhe: 'Detalhe da viagem',
      semFiltro: 'Nenhuma viagem com esses filtros.', escolha: 'Escolha uma viagem na lista.', detalheVazio: '', naoAchou: 'Viagem não encontrada.',
      vazia: () => 'Nenhuma viagem pedida ainda. Os pedidos chegam por Solicitar Viagem ou pelo app.',
      antigas: (n, aberto) => aberto ? 'Esconder as antigas' : `Ver as encerradas há mais de 30 dias (${n})`,
    },
    topoAcoes: estreita => (estreita ? `<button type="button" class="imt-cab-b" data-fvg="livres" aria-label="Veículos livres por data" title="Veículos livres por data">${bico('truck')}</button>`
      : `<button type="button" class="btn btn-secondary" data-fvg="livres">${bico('truck')} Veículos livres por data</button>`) + frmGpsBotao('captura_viagens', estreita),
    linha: fvgLinha, buscar: id => ({ data: FVG.lista.find(v => v.id === id) || null }),
    cabeca: frmViagemCabeca, topo: fvgTopo, passo: fvgProximo, corpo: fvgCorpo, acao: fvgAcao, aoDesenhar: frotaAssinarFotos,
    clique: ev => {
      const b = ev.target.closest('[data-fvg],[data-frm]')
      if (b && b.dataset.fvg === 'livres') fvgLivres()
      else if (b) frmGpsJanela('captura_viagens', 'O app guarda onde o veículo estava na saída e na chegada. Não segue o motorista pelo caminho.', () => T.pintar())
    },
    aoAbrir: id => frmEndereco({ item: id }), aoFechar: () => frmEndereco({ item: '' }),
  })
  FVG.abas = frmAbas(document.querySelector('.fade-in'), (id, perguntar) => {
    if (perguntar) return T.podeDescartar()
    T.mostrar(id === 'lista')
    if (id === 'linha') fvlDesenhar()
  })
  const q = frmLerEndereco()
  await FVG.abas.ir(q.ver)
  await Promise.all([frmGpsCarregar(),
    db.from('frota_veiculos').select('id,placa,modelo,tipo,status,capacidade_passageiros,setor_id,dedicado_setor,setor:unidades_organizacionais(sigla,nome)').eq('ativo', true).neq('status', 'baixado').order('placa').then(r => { FVG.veiculos = r.data || [] }),
    db.from('frota_motoristas').select('id,nome,cnh_validade,habilitacao_fluvial_validade,status').eq('ativo', true).eq('status', 'ativo').order('nome').then(r => { FVG.motoristas = r.data || [] })])
  await fvgCarregar(q.item)
}

async function fvgCarregar(item) {
  const { data, error } = await frmTudo(() => db.from('vw_frota_viagens_detalhe').select('*').order('data_saida_prevista', { ascending: false }).order('id'))
  if (error) { FVG.tela.erro(`As viagens não carregaram: ${esc(error.message)}`); return }
  FVG.lista = data
  const n = p => data.filter(v => fvgPasso(v) === p).length, atrasadas = n('atrasada'), aprovar = n('aprovar')
  frmContar('fvg-n-lista', atrasadas + aprovar, [aprovar ? `${aprovar} para aprovar` : '', atrasadas ? `${atrasadas} sem chegada registrada` : ''].filter(Boolean).join(' · '))
  document.getElementById('fvg-frase').textContent = [frmQtd(aprovar, 'pedido para aprovar', 'pedidos para aprovar'), `${n('sair')} para sair`, `${n('estrada') + atrasadas} na estrada`].join(' · ')
  FVG.tela.desenhar(item)
  if (FVG.abas.atual === 'linha') fvlDesenhar()
}

// ── Lista e detalhe ─────────────────────────────────────────────────
function fvgLinha(v) {
  const p = fvgPasso(v), partes = fvgPartes(v).length
  const extra = { atrasada: `Voltava ${frmFalta(v.data_retorno_prevista)}`, aprovar: `Sai ${frmFalta(v.data_saida_prevista)}`, sair: `Sai ${frmFalta(v.data_saida_prevista)}`, estrada: `Volta ${frmFalta(v.data_retorno_prevista)}` }[p] || (v.avarias ? 'Voltou com avaria' : '')
  return { titulo: frmViagem(v), sit: p === 'atrasada' ? 'Sem chegada' : fvLabel(v), nivel: FVG_NIVEL[p], extra: esc(extra),
    meta: `${esc(frmPeriodo(v))}<br>${esc([v.solicitante_nome, v.setor_sigla].filter(Boolean).join(', '))} · ${v.veiculo_placa ? `${esc(frmVeiculo(v))}${v.motorista_nome ? `, ${esc(v.motorista_nome)}` : ''}` : frmQtd(v.passageiros || 1, 'pessoa', 'pessoas')}${partes ? ` · dividida em ${partes + 1} veículos` : ''}` }
}

function fvgTopo(v) {
  const p = fvgPasso(v), porque = v.motivo_recusa || v.motivo_cancelamento || fvExplicacao(v)
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(frmViagem(v))}</h4>
    <p class="imt-meta">${esc(frmPeriodo(v))}</p>
    <p class="imt-det-sit imt-${FVG_NIVEL[p]}">${esc(p === 'atrasada' ? 'Sem chegada registrada' : fvLabel(v))}</p>
    ${porque && p === 'nao' ? `<p class="imt-desc">${esc(porque)}</p>` : ''}${v.finalidade ? `<p class="imt-desc">${esc(v.finalidade)}</p>` : ''}</header>`
}

function fvgProximo(v) {
  const p = fvgPasso(v)
  if (p === 'aprovar') return { texto: `Sai ${frmFalta(v.data_saida_prevista)}. Escolha o veículo e o motorista.`, acao: 'aprovar', rotulo: 'Aprovar' }
  if (p === 'atrasada') return { texto: `Devia ter voltado ${frmFalta(v.data_retorno_prevista)}. Peça ao motorista para registrar a chegada no app: enquanto isso, ele não pode ir em outra viagem.`, ...(frmWhats(v.motorista_telefone) ? { acao: 'falar', rotulo: 'Falar com o motorista' } : {}) }
  if (p === 'sair') return { texto: `Sai ${frmFalta(v.data_saida_prevista)}. O motorista registra a saída no app.` }
  if (p === 'estrada') return { texto: `Na estrada. A volta está prevista para ${frmFalta(v.data_retorno_prevista)}.` }
  return null
}

function fvgCorpo(v) {
  const partes = fvgPartes(v)
  return frmAvaria(v)
    + imtSec('Quem vai', imtDl([['Pediu', `${esc(v.solicitante_nome || '')}${v.setor_sigla ? ` (${esc(v.setor_sigla)})` : ''}`], ['Telefone', frmTelefone(v.solicitante_telefone)], ['Pessoas', v.passageiros ? String(v.passageiros) : '']]) + fpResumoHTML(v))
    + frmTrajeto(v)
    + (v.veiculo_id || v.motorista_id ? imtSec('Veículo e motorista', imtDl([['Veículo', `${esc(frmVeiculo(v))}${v.veiculo_dedicado ? ` <span class="imt-meta">(só do setor ${esc(v.veiculo_setor_sigla || '')})</span>` : ''}`], ['Motorista', esc(v.motorista_nome || '')], ['Telefone', frmTelefone(v.motorista_telefone)],
      ['Liberado por', v.dedicado_liberado ? `${esc(v.dedicado_liberado_por_nome || '—')}${v.dedicado_liberado_em ? ` em ${esc(formatDataHora(v.dedicado_liberado_em))}` : ''}${v.dedicado_liberado_justificativa ? `<br>${esc(v.dedicado_liberado_justificativa)}` : ''}` : '']])) : '')
    + (partes.length ? imtSec(`Dividida em ${partes.length + 1} veículos`, `<div class="imt-docs frm-nota-1">${partes.map(x => `<button type="button" class="btn btn-sm btn-secondary" data-imt-abrir="${esc(x.id)}">${esc(frmVeiculo(x))}</button>`).join('')}</div>`) : '')
    + frmRegistros(v)
    + (fvgPasso(v) === 'aprovar' ? imtSec('Outras ações', '<div class="imt-docs frm-nota-1"><button type="button" class="btn btn-sm btn-secondary" data-imt-acao="recusar">Recusar</button></div>') : '')
}

// ── Ações ───────────────────────────────────────────────────────────
function fvgAcao(acao, v) {
  if (acao === 'falar') { window.open(frmWhats(v.motorista_telefone), '_blank', 'noopener'); return }
  if (acao === 'aprovar') { fvaAbrir(v); return }
  const j = FVG.tela.formulario('Recusar o pedido', `${frmRot('fvg-motivo', 'Motivo')}<textarea class="form-control" id="fvg-motivo" rows="3"></textarea><p class="imt-nota">Quem pediu recebe este motivo.</p>`, 'Recusar', true)
  j.ok.addEventListener('click', () => {
    const m = j.el.querySelector('#fvg-motivo')
    if (!m.value.trim()) { toast('Escreva o motivo.', 'warning'); m.focus(); return }
    fvgConcluir(v, j, () => db.rpc('frota_recusar_viagem', { p_viagem_id: v.id, p_motivo: m.value.trim() }), 'Pedido recusado.')
  })
}
// Resolvido um pedido, abre o seguinte da fila.
async function fvgConcluir(v, j, chamada, certo) {
  if (!await frmGravar(j.ok, chamada, certo)) return
  const proximo = frmSeguinte(FVG.tela, v.id)
  j.fechar()
  await fvgCarregar(proximo)
}

// Veículos livres por data: a mesma consulta usada na aprovação (frota_veiculos_disponiveis). Só responde; não reserva nada.
function fvgLivres() {
  const ini = new Date(); ini.setMinutes(0, 0, 0)
  const j = imtJanela('Veículos livres por data', `<p class="imt-nota frm-nota-1">Mostra quem não tem viagem aprovada nem está na oficina no período. Consultar não reserva o veículo.</p>
    <div class="imt-2col"><div>${frmRot('disp-inicio', 'Saída')}<input class="form-control" type="datetime-local" id="disp-inicio" value="${frmDiaHora(ini)}"></div>
      <div>${frmRot('disp-fim', 'Volta')}<input class="form-control" type="datetime-local" id="disp-fim" value="${frmDiaHora(new Date(ini.getTime() + 2 * 36e5))}"></div></div>
    <div id="disp-resultado" class="imt-mt" aria-live="polite"></div>`, 'Consultar', 520, { soConsulta: true })
  j.ok.id = 'disp-consultar'
  j.ok.addEventListener('click', async () => {
    const de = j.el.querySelector('#disp-inicio').value, ate = j.el.querySelector('#disp-fim').value, onde = j.el.querySelector('#disp-resultado')
    if (!de || !ate || new Date(ate) <= new Date(de)) { toast('A volta precisa ser depois da saída.', 'warning'); return }
    const volta = btnEspera(j.ok)
    // Os que são só de um setor entram na lista, com o aviso, para não parecerem livres nem sumidos.
    const { data, error } = await db.rpc('frota_veiculos_disponiveis', { p_inicio: new Date(de).toISOString(), p_fim: new Date(ate).toISOString(), p_incluir_dedicados: true })
    volta()
    if (error) { onde.innerHTML = `<p class="frm-falha">Não foi possível consultar: ${esc(error.message)}</p>`; return }
    const l = data || [], livres = l.filter(x => !x.dedicado_setor).length
    onde.innerHTML = `<p class="frm-nota-1"><strong>${frmQtd(livres, 'veículo livre', 'veículos livres')}</strong> de ${FVG.veiculos.length}.</p>
      <ul class="frm-pecas">${l.map(x => `<li><span>${esc(frmVeiculo(x))}${x.capacidade_passageiros ? `<br><span class="imt-meta">Leva ${frmQtd(x.capacidade_passageiros, 'passageiro', 'passageiros')}</span>` : ''}</span><span class="imt-${x.dedicado_setor ? 'neutro' : 'feito'}">${x.dedicado_setor ? 'Só de um setor' : 'Livre'}</span></li>`).join('')}</ul>`
  })
}

if (typeof module !== 'undefined') module.exports = { fvgPasso, fvgDef }
