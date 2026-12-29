// Biomonitor — Equipamentos, tela de mesa. Duas abas sobre a peça comum (js/lista-detalhe.js):
// Movimento (problemas avisados e cautelas, pelo que fazer) e Equipamentos (o que o projeto tem). Prefixo beq.
// A retirada é assinada pelo monitor no app (js/biomonitor-equipamentos.js); aqui a mesa valida, recebe de volta e cadastra.

const BEQ = { equip: [], cautelas: [], problemas: [], grupos: [], mov: [], tela: null, cat: null, abas: null }

const BEQ_PASSOS = {
  problema: { rotulo: 'Problema avisado',     curto: 'Problemas',     dica: 'O monitor avisou', urgente: true },
  atrasada: { rotulo: 'Devolução atrasada',   curto: 'Atrasadas',     dica: 'Passou do prazo', urgente: true },
  validar:  { rotulo: 'Cautela para validar', curto: 'Para validar',  dica: 'O monitor assinou no app', urgente: true },
  campo:    { rotulo: 'Com os monitores',     curto: 'Com monitores', dica: 'Dentro do prazo' },
  feito:    { rotulo: 'Encerradas',           curto: 'Encerradas' },
}
const BEQ_SIT = {
  em_cautela: { rotulo: 'Com monitor',   nivel: 'info' },
  manutencao: { rotulo: 'Em manutenção', nivel: 'alerta' },
  disponivel: { rotulo: 'Disponível',    nivel: 'feito' },
  baixado:    { rotulo: 'Baixado',       nivel: 'neutro' },
}
const BEQ_PROBLEMA = { dano: 'Dano', defeito: 'Defeito', extravio: 'Extravio', perda: 'Perda', outro: 'Outro problema' }
const BEQ_CATEGORIA = {
  gps: 'GPS', camera: 'Câmera', equip_medicao: 'Equipamento de medição', equip_mergulho: 'Equipamento de mergulho', embarcacao: 'Embarcação',
  radio_comunicacao: 'Rádio de comunicação', informatica: 'Informática', mobiliario_campo: 'Mobiliário de campo', outro: 'Outro',
}
// Campos próprios de cada categoria, guardados em `especificacoes` (jsonb). Categoria nova = uma linha aqui e o valor no enum do banco.
const BEQ_ESPEC = {
  gps:               [['imei', 'IMEI'], ['capacidade_bateria', 'Capacidade da bateria'], ['precisao_m', 'Precisão (m)']],
  camera:            [['resolucao', 'Resolução'], ['tipo_bateria', 'Tipo de bateria'], ['cartao_memoria_gb', 'Cartão de memória (GB)']],
  equip_medicao:     [['unidade_medida', 'Unidade de medida'], ['faixa_medicao', 'Faixa de medição']],
  equip_mergulho:    [['tamanho', 'Tamanho ou numeração']],
  embarcacao:        [['motor_potencia_hp', 'Potência do motor (HP)'], ['capacidade_pessoas', 'Capacidade (pessoas)'], ['combustivel', 'Combustível']],
  radio_comunicacao: [['frequencia', 'Frequência'], ['alcance_km', 'Alcance (km)']],
  informatica:       [['sistema_operacional', 'Sistema operacional'], ['armazenamento_gb', 'Armazenamento (GB)']],
}

// ── Regras (puras) ──────────────────────────────────────────────────
function beqPasso(c, hoje) {
  if (c.status === 'devolvida') return 'feito'
  if (c.data_prevista_devolucao && c.data_prevista_devolucao < hoje) return 'atrasada'
  return c.validado_por ? 'campo' : 'validar'
}
const _beqDia = d => Date.parse(d + 'T12:00:00')
function beqPrazo(c, hoje) {
  const d = c.data_prevista_devolucao
  if (!d) return 'Sem prazo'
  const n = Math.round((_beqDia(d) - _beqDia(hoje)) / 864e5)
  return n < 0 ? `Atrasada ${-n} ${n === -1 ? 'dia' : 'dias'}` : n === 0 ? 'Devolver hoje' : `Devolver em ${n} ${n === 1 ? 'dia' : 'dias'}`
}
const beqFora = c => (c.itens || []).filter(i => !i.devolvido_em)
function beqJuntar(problemas, cautelas, hoje) {
  return [
    ...problemas.map(d => ({ id: 'o:' + d.id, tipo: 'problema', passo: d.status === 'resolvida' ? 'feito' : 'problema', quando: Date.parse(d.criado_em), vez: (d.status === 'resolvida' ? -1 : 1) * Date.parse(d.criado_em), d })),
    ...cautelas.map(d => { const passo = beqPasso(d, hoje); return { id: 'c:' + d.id, tipo: 'cautela', passo, quando: Date.parse(d.assinado_em), vez: passo === 'feito' ? -Date.parse(d.assinado_em) : d.data_prevista_devolucao ? _beqDia(d.data_prevista_devolucao) : Infinity, d } }),
  ]
}
const beqDoMov = id => /^[co]:/.test(id)   // c: cautela · o: problema · sem prefixo: equipamento
const beqItens = c => { const l = c.itens || []; return l.length ? l[0].descricao + (l.length > 1 ? ` e mais ${l.length - 1}` : '') : 'Cautela sem itens' }

const beqDef = {
  campos: {
    passo: { titulo: 'O que fazer', valor: x => x.passo, opcoes: BEQ_PASSOS },
    tipo: { titulo: 'O que é', valor: x => x.tipo, opcoes: { problema: { rotulo: 'Problema avisado' }, cautela: { rotulo: 'Cautela' } } },
    monitor: { titulo: 'Monitor', valor: x => x.d.monitor_id, nome: x => x.d.monitor_nome || 'Sem nome', todos: 'Todos' },
  },
  texto: ({ d }) => [d.monitor_nome, d.equipamento_descricao, d.equipamento_codigo, d.descricao, ...(d.itens || []).flatMap(i => [i.descricao, i.codigo, i.plaqueta])].join(' '),
  antiga: x => x.passo === 'feito' && Date.now() - x.quando > 180 * 864e5,
  ordenar: l => [...l].sort((a, b) => a.vez - b.vez),
}
const beqDefCat = {
  campos: {
    situacao: { titulo: 'Situação', valor: e => e.status, opcoes: BEQ_SIT },
    categoria: { titulo: 'Categoria', valor: e => e.categoria, nome: e => BEQ_CATEGORIA[e.categoria] || e.categoria, todos: 'Todas' },
    grupo: { titulo: 'Grupo', valor: e => e.grupo_id, nome: e => e.grupo_nome || 'Sem nome', sem: 'Sem grupo', todos: 'Todos' },
  },
  marcas: { plaqueta: { rotulo: 'Sem plaqueta', vale: e => !e.plaqueta } },
  texto: e => [e.descricao, e.marca, e.modelo, e.codigo, e.plaqueta, e.numero_serie, e.com_monitor].join(' '),
  ordenar: l => [...l].sort((a, b) => String(a.descricao).localeCompare(b.descricao, 'pt-BR')),
}

// ── Carga ───────────────────────────────────────────────────────────
async function beqIniciar() {
  const usuario = await carregarUsuario()
  if (!usuario) { location.href = '../index.html'; return }
  if (!['super_admin', 'gestor', 'tecnico'].includes(usuario.perfil)) { location.href = '../pages/dashboard.html'; return }
  document.getElementById('app').innerHTML = `${gerarLayout('Biomonitor — Equipamentos', 'biomonitor-equipamentos')}<div class="fade-in"><div id="beq-falha" role="alert"></div>${
    imtAbasHTML('beq', 'O que ver', [{ id: 'movimento', rotulo: 'Cautelas e problemas', icone: 'clipboard' }, { id: 'equipamentos', rotulo: 'Equipamentos', icone: 'list' }])}</div></div></div></div>`
  carregarLogosSidebar()

  const comum = { eu: () => usuario.id, vaziaInteira: true, aoFechar: () => imtEndereco({ item: '' }), aoAbrir: id => imtEndereco({ item: id }), aoDesenhar: imtAssinar }
  const T = BEQ.tela = imtCriar({ id: 'beqm', ...comum, ficha: 'beq-ficha', el: document.getElementById('beq-movimento'), chave: 'siguc_bio_cautelas_tela',
    def: beqDef, lista: () => BEQ.mov, agrupar: { passo: 'O que fazer', monitor: 'Monitor' },
    textos: {
      lista: 'Lista de cautelas e problemas', buscar: 'Buscar monitor ou equipamento…', buscarRotulo: 'Buscar cautela ou problema', detalhe: 'Detalhe',
      semFiltro: 'Nada com esses filtros.', escolha: 'Escolha um item na lista.', detalheVazio: '', naoAchou: 'Item não encontrado.',
      vazia: () => 'Nenhuma cautela ainda. Ela nasce quando o monitor retira um equipamento no app.',
      antigas: (n, aberto) => aberto ? 'Esconder as antigas' : `Ver as encerradas há mais de 6 meses (${n})`,
    },
    linha: beqLinha, buscar: id => ({ data: BEQ.mov.find(x => x.id === id) || null }), cabeca: x => x.tipo === 'cautela' ? 'Cautela' : 'Problema avisado',
    topo: beqTopo, passo: beqProximo, corpo: beqCorpo, acao: beqAcao,
  })
  const C = BEQ.cat = imtCriar({ id: 'beqc', ...comum, ficha: 'beq-ficha-cat', el: document.getElementById('beq-equipamentos'), acoes: document.getElementById('beq-acoes'), chave: 'siguc_bio_equipamentos_tela',
    def: beqDefCat, lista: () => BEQ.equip, agrupar: { situacao: 'Situação', categoria: 'Categoria', grupo: 'Grupo' },
    textos: {
      lista: 'Lista de equipamentos', buscar: 'Buscar equipamento, código ou plaqueta…', buscarRotulo: 'Buscar equipamento', detalhe: 'Detalhe do equipamento', todos: 'Todos',
      semFiltro: 'Nenhum equipamento com esses filtros.', escolha: 'Escolha um equipamento na lista.', detalheVazio: '', naoAchou: 'Equipamento não encontrado.',
      vazia: () => 'Nenhum equipamento cadastrado.',
    },
    topoAcoes: estreita => estreita ? `<button type="button" class="imt-cab-b" data-beq="novo" aria-label="Novo equipamento">${bico('plus')}</button>` : `<button type="button" class="btn btn-primary" data-beq="novo">${bico('plus')} Novo equipamento</button>`,
    linha: beqLinhaCat, buscar: id => ({ data: BEQ.equip.find(e => e.id === id) || null }), cabeca: e => e.codigo || 'Equipamento',
    topo: beqTopoCat, passo: beqProximoCat, corpo: beqCorpoCat, acao: beqAcaoCat, clique: ev => { if (ev.target.closest('[data-beq="novo"]')) beqJanela() },
  })
  BEQ.abas = imtAbas(document.querySelector('.fade-in'), (id, perguntar) => {
    if (perguntar) return (id === 'movimento' ? C : T).podeDescartar()
    T.mostrar(id === 'movimento'); C.mostrar(id === 'equipamentos')
    imtEndereco({ item: '' })
  })
  const { ver, item } = imtLerEndereco()
  await BEQ.abas.ir(item ? (beqDoMov(item) ? 'movimento' : 'equipamentos') : ver)
  await beqCarregar(item)
  pmoDoEndereco(b => beqJanela(null, b))
}

async function beqCarregar(item) {
  const [eq, ca, pr, gr] = await Promise.all([
    imtTudo(() => db.from('vw_biomonitor_equipamentos_status').select('*').order('descricao').order('id')),
    imtTudo(() => db.from('vw_biomonitor_cautelas_detalhe').select('*').order('assinado_em', { ascending: false }).order('id')),
    imtTudo(() => db.from('vw_biomonitor_ocorrencias_equipamento').select('*').order('criado_em', { ascending: false }).order('id')),
    db.from('grupos_biomonitor').select('id,nome').eq('ativo', true).order('nome'),
    pmoCarregar('biomonitor'),
  ])
  pmoEspera(b => beqJanela(null, b))
  if (!eq.error) BEQ.equip = eq.data
  if (!ca.error) BEQ.cautelas = ca.data
  if (!pr.error) BEQ.problemas = pr.data
  if (!gr.error) BEQ.grupos = gr.data || []
  // Uma parte que falha é dita na tela: lista curta não pode parecer "não há problema".
  document.getElementById('beq-falha').innerHTML = [[eq, 'Os equipamentos'], [ca, 'As cautelas'], [pr, 'Os problemas avisados']].filter(([r]) => r.error)
    .map(([r, nome]) => `<p class="alert alert-danger">${nome} não carregaram. Atualize a página. ${esc(r.error.message)}</p>`).join('')
  BEQ.mov = beqJuntar(BEQ.problemas, BEQ.cautelas, imtDia())
  const n = p => BEQ.mov.filter(x => x.passo === p).length, com = s => BEQ.equip.filter(e => e.status === s).length
  imtContar('beq-n-movimento', n('problema') + n('atrasada') + n('validar'), 'Para resolver')
  document.getElementById('beq-frase').textContent = [imtQtd(BEQ.equip.length, 'equipamento', 'equipamentos'), `${com('disponivel')} ${com('disponivel') === 1 ? 'disponível' : 'disponíveis'}`, `${com('em_cautela')} com monitores`, `${com('manutencao')} em manutenção`].join(' · ')
  const doMov = !!item && beqDoMov(item)
  BEQ.tela.desenhar(doMov ? item : undefined)
  BEQ.cat.desenhar(doMov ? undefined : item)
}
// Da ficha do equipamento para a cautela ou o problema dele, e de volta
async function beqIr(aba, item) { if (await BEQ.abas.ir(aba)) (aba === 'movimento' ? BEQ.tela : BEQ.cat).abrir(item) }

// ── Cautelas e problemas ────────────────────────────────────────────
function beqSit(x) {
  if (x.tipo === 'problema') return x.passo === 'feito' ? ['Resolvido', 'feito'] : [BEQ_PROBLEMA[x.d.tipo] || x.d.tipo, 'erro']
  if (x.passo === 'feito') return ['Devolvida', 'feito']
  return [beqPrazo(x.d, imtDia()), { atrasada: 'erro', validar: 'alerta', campo: 'info' }[x.passo]]
}
const beqCurto = (t, n = 90) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s }
function beqLinha(x) {
  const { d } = x, [sit, nivel] = beqSit(x)
  return x.tipo === 'problema'
    ? { titulo: d.equipamento_descricao, meta: esc(`${d.monitor_nome || 'Sem nome'} · ${beqCurto(d.descricao)}`), sit, nivel, extra: esc(imtDataHora(d.criado_em)) }
    : { titulo: beqItens(d), meta: esc(`${d.monitor_nome || 'Sem nome'} · assinou em ${imtDataHora(d.assinado_em)}`), sit, nivel, extra: x.passo === 'atrasada' && !d.validado_por ? 'Falta validar' : d.status === 'parcial' ? 'Voltou uma parte' : '' }
}
function beqTopo(x) {
  const { d } = x, [sit, nivel] = beqSit(x)
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(x.tipo === 'problema' ? d.equipamento_descricao : beqItens(d))}</h4>
    <p class="imt-meta">${esc(d.monitor_nome || 'Sem nome')} · ${esc(imtDataHora(x.tipo === 'problema' ? d.criado_em : d.assinado_em))}</p>
    <p class="imt-det-sit imt-${nivel}">${esc(sit)}</p>${x.tipo === 'problema' ? `<p class="imt-desc">${esc(d.descricao)}</p>` : ''}</header>`
}
function beqProximo(x) {
  if (x.passo === 'feito') return null
  if (x.tipo === 'problema') return { texto: 'Veja o que houve e diga como o equipamento fica.', acao: 'tratar', rotulo: 'Resolver' }
  if (x.passo === 'validar') return { texto: 'Confira os itens e o prazo. Ao validar, os avisos de vencimento passam a chegar para você.', acao: 'validar', rotulo: 'Validar a cautela' }
  return { texto: x.passo === 'atrasada' ? 'O prazo passou. Fale com o monitor e registre quando receber de volta.' : 'Registre quando estiver com o equipamento na mão.', acao: 'devolver', rotulo: 'Registrar devolução' }
}
const beqBtn = (a, r, mais = '') => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${a}"${mais}>${r}</button>`
function beqCorpo(x) {
  const { d } = x
  if (x.tipo === 'problema') {
    const e = BEQ.equip.find(i => i.id === d.equipamento_id)
    return imtSec('Fotos', imtFotos((d.fotos_urls || []).map((u, i) => [`Foto ${i + 1}`, u])) || '<p class="imt-nota imt-nota-1">O monitor não enviou fotos.</p>')
      + imtSec('O equipamento', imtDl([['Código', esc(d.equipamento_codigo || '')], ['Situação hoje', e ? esc((BEQ_SIT[e.status] || {}).rotulo || e.status) : ''], ['Está com', e ? esc(e.com_monitor || '') : ''], ['Tipo', esc(BEQ_PROBLEMA[d.tipo] || d.tipo)], ['Resolvido em', x.passo === 'feito' && d.validado_em ? esc(imtDataHora(d.validado_em)) : '']])
        + `<div class="imt-docs">${e ? beqBtn('ver-equip', 'Abrir o equipamento', ` data-id="${esc(e.id)}"`) : ''}</div>`)
  }
  const itens = d.itens || []
  return imtSec('Itens', `<ul class="beq-itens">${itens.map(i => `<li><span><b>${esc(i.descricao)}</b><span class="imt-meta">${esc([i.codigo, i.plaqueta ? 'plaqueta ' + i.plaqueta : ''].filter(Boolean).join(' · '))}</span></span><span class="imt-${i.devolvido_em ? 'feito' : 'neutro'}">${i.devolvido_em ? `Voltou em ${esc(imtDataHora(i.devolvido_em))}` : 'Com o monitor'}</span></li>`).join('')}</ul>`)
    + imtSec('A cautela', imtDl([['Monitor', esc(d.monitor_nome || '')], ['Assinou em', esc(imtDataHora(d.assinado_em))], ['Devolver até', d.data_prevista_devolucao ? esc(formatData(d.data_prevista_devolucao)) : 'Sem prazo'], ['Validada em', d.validado_em ? esc(imtDataHora(d.validado_em)) : x.passo === 'feito' ? '' : '<span class="imt-alerta">Ainda não validada</span>'], ['Termo', d.termo_versao ? `Versão ${esc(d.termo_versao)}` : '']]))
    + (x.passo === 'validar' ? imtSec('Outras ações', `<div class="imt-docs">${beqBtn('devolver', 'Registrar devolução')}</div>`) : x.passo === 'atrasada' && !d.validado_por ? imtSec('Outras ações', `<div class="imt-docs">${beqBtn('validar', 'Validar a cautela')}</div>`) : '')
}
async function beqAcao(acao, x, botao) {
  const T = BEQ.tela, { d } = x, depois = () => beqCarregar(imtSeguinte(T, x.id))
  if (acao === 'ver-equip') { beqIr('equipamentos', botao.dataset.id); return }
  if (acao === 'validar') {
    const j = T.formulario('Validar a cautela', `${imtRot('beq-prazo', 'Devolver até')}<input class="form-control" type="date" id="beq-prazo" value="${esc(d.data_prevista_devolucao || '')}">
      <p class="imt-nota">Ajuste a data se precisar. Você passa a receber os avisos deste prazo.</p>`, 'Validar')
    j.ok.addEventListener('click', async () => {
      if (await imtGravar(j.ok, () => db.rpc('biomonitor_validar_cautela', { p_cautela_id: d.id, p_nova_data_prevista: j.el.querySelector('#beq-prazo').value || null }), 'Cautela validada.')) { j.fechar(); depois() }
    })
    return
  }
  if (acao === 'devolver') {
    const j = T.formulario('Registrar devolução', `<fieldset class="beq-marcar"><legend class="imt-rot">O que voltou</legend>${beqFora(d).map(i => `<label class="imt-check"><input type="checkbox" value="${esc(i.equipamento_id)}" checked> <span>${esc(i.descricao)}${i.codigo ? ` <span class="imt-meta">${esc(i.codigo)}</span>` : ''}</span></label>`).join('')}</fieldset>
      ${imtRot('beq-obs', 'Observação', true)}<textarea class="form-control" id="beq-obs" rows="2" placeholder="Estado de conservação, avaria"></textarea>
      <p class="imt-nota">O que voltar fica disponível para outra retirada; o que já está em manutenção ou baixado continua assim. Voltou com defeito? Mude a situação depois, na ficha do equipamento.</p>`, 'Registrar')
    j.ok.addEventListener('click', async () => {
      const ids = [...j.el.querySelectorAll('.beq-marcar input:checked')].map(c => c.value)
      if (!ids.length) { toast('Marque o que voltou.', 'warning'); return }
      if (await imtGravar(j.ok, () => db.rpc('biomonitor_devolver_equipamentos', { p_cautela_id: d.id, p_equipamento_ids: ids, p_observacao: j.el.querySelector('#beq-obs').value.trim() || null }), 'Devolução registrada.')) { j.fechar(); depois() }
    })
    return
  }
  // tratar
  const e = BEQ.equip.find(i => i.id === d.equipamento_id), fora = beqComMonitor(e)
  const j = T.formulario('Resolver o problema', `${imtRot('beq-fica', 'Como fica o equipamento')}<select class="form-control" id="beq-fica"><option value="">Continua como está</option>${fora ? '' : '<option value="disponivel">Disponível</option>'}<option value="manutencao">Vai para manutenção</option>${pmoSemBaixa(e) ? '' : '<option value="baixado">Baixar (perda ou extravio confirmado)</option>'}</select>
    ${pmoSemBaixa(e) ? '<p class="imt-nota">Este equipamento tem ficha no Patrimônio. Se foi perdido, a baixa é pedida lá.</p>' : ''}${fora ? `<p class="imt-nota">Ele ainda está com ${esc(e.com_monitor || 'o monitor')}. Para ficar disponível, registre a devolução na cautela.</p>` : ''}`, 'Marcar como resolvido')
  j.ok.addEventListener('click', async () => {
    if (await imtGravar(j.ok, () => db.rpc('biomonitor_tratar_ocorrencia_equipamento', { p_ocorrencia_id: d.id, p_novo_status: 'resolvida', p_novo_status_equipamento: j.el.querySelector('#beq-fica').value || null }), 'Problema resolvido.')) { j.fechar(); depois() }
  })
}

// ── Equipamentos ────────────────────────────────────────────────────
const beqModelo = e => [e.marca, e.modelo].filter(Boolean).join(' ')
// Com o monitor = cautela aberta, qualquer que seja a situação: quem foi para manutenção pode ainda não ter voltado.
const beqComMonitor = e => !!e && (e.status === 'em_cautela' || !!e.cautela_aberta_id)
const beqCautelaDe = e => BEQ.cautelas.find(c => c.id === e.cautela_aberta_id)
function beqLinhaCat(e) {
  const s = BEQ_SIT[e.status] || { rotulo: e.status, nivel: 'neutro' }
  return { titulo: e.descricao, meta: esc([BEQ_CATEGORIA[e.categoria] || e.categoria, beqModelo(e), e.codigo].filter(Boolean).join(' · ')), sit: s.rotulo, nivel: s.nivel, extra: esc(e.com_monitor || '') }
}
function beqTopoCat(e) {
  const s = BEQ_SIT[e.status] || { rotulo: e.status, nivel: 'neutro' }
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(e.descricao)}</h4><p class="imt-meta">${esc([BEQ_CATEGORIA[e.categoria] || e.categoria, beqModelo(e)].filter(Boolean).join(' · '))}</p><p class="imt-det-sit imt-${s.nivel}">${esc(s.rotulo)}</p></header>`
}
function beqProximoCat(e) {
  const c = beqCautelaDe(e)
  if (e.status === 'em_cautela') return { texto: `Está com ${e.com_monitor || 'um monitor'}${c && c.data_prevista_devolucao ? `, até ${formatData(c.data_prevista_devolucao)}` : ''}.`, ...(c ? { acao: 'ver-cautela', rotulo: 'Abrir a cautela' } : {}) }
  if (beqComMonitor(e)) return { texto: `${e.status === 'baixado' ? 'Foi baixado' : 'Vai para manutenção'}, mas ainda está na cautela de ${e.com_monitor || 'um monitor'}. Registre a devolução quando ele voltar.`, acao: 'ver-cautela', rotulo: 'Abrir a cautela' }
  if (e.status === 'manutencao' && pmoConserto(e)) return { texto: `No conserto pelo Patrimônio, em ${pmoConserto(e).oficina}. Fica disponível quando a volta for registrada lá, prevista para ${patDia(pmoConserto(e).ate)}.` }
  if (e.status === 'manutencao') return { texto: 'Quando voltar do conserto, libere para os monitores.', acao: 'liberar', rotulo: 'Deixar disponível' }
  return null
}
function beqCorpoCat(e) {
  const espec = (BEQ_ESPEC[e.categoria] || []).map(([k, r]) => [r, esc((e.especificacoes || {})[k] || '')])
  const passou = [
    ...BEQ.cautelas.filter(c => (c.itens || []).some(i => i.equipamento_id === e.id)).map(c => { const i = c.itens.find(y => y.equipamento_id === e.id); return { em: c.assinado_em, txt: `Com ${c.monitor_nome || 'monitor'}${i.devolvido_em ? `, até ${imtDataHora(i.devolvido_em)}` : ', ainda não devolveu'}`, id: 'c:' + c.id, rotulo: 'Ver a cautela' } }),
    ...BEQ.problemas.filter(p => p.equipamento_id === e.id).map(p => ({ em: p.criado_em, txt: `${BEQ_PROBLEMA[p.tipo] || p.tipo}: ${beqCurto(p.descricao, 120)}${p.status === 'resolvida' ? ' (resolvido)' : ''}`, id: 'o:' + p.id, rotulo: 'Ver o problema' })),
  ].sort((a, b) => Date.parse(b.em) - Date.parse(a.em))
  return imtSec('Foto', imtFotos([[e.descricao, e.foto_url]]))
    + imtSec('Cadastro', imtDl([['Código', esc(e.codigo || '')], ['Plaqueta', esc(e.plaqueta || 'Sem plaqueta')], ['Nº de série', esc(e.numero_serie || '')], ['Grupo', esc(e.grupo_nome || '')], ['Comprado em', e.data_aquisicao ? esc(formatData(e.data_aquisicao)) : ''], ['Fornecedor', esc(e.fornecedor || '')], ...espec, ['Observação', esc(e.observacoes || '')]])
      + `<div class="imt-docs">${beqBtn('editar', 'Editar')}</div>`)
    + pmoSecao(e)
    + imtSec('Por onde passou', passou.length ? `<ol class="imt-evs">${passou.map(p => `<li class="imt-ev"><div class="imt-ev-quando">${esc(imtDataHora(p.em))}</div><div class="imt-ev-txt">${esc(p.txt)}</div>${beqBtn('ver-mov', p.rotulo, ` data-id="${esc(p.id)}"`)}</li>`).join('')}</ol>` : '<p class="imt-nota imt-nota-1">Nenhum monitor retirou este equipamento ainda.</p>')
}
async function beqAcaoCat(acao, e, botao) {
  if (pmoAcao(acao, e, BEQ.cat, beqCarregar)) return
  if (acao === 'editar') beqJanela(e)
  else if (acao === 'ver-cautela') beqIr('movimento', 'c:' + e.cautela_aberta_id)
  else if (acao === 'ver-mov') beqIr('movimento', botao.dataset.id)
  else if (acao === 'liberar' && await imtGravar(botao, () => imtMudar('biomonitor_equipamentos', e.id, { status: 'disponivel' }), 'Equipamento disponível.')) beqCarregar(e.id)
}

// ── Cadastro ────────────────────────────────────────────────────────
// O que chegou do Patrimônio já diz que tipo de equipamento é (categoria de lá → de cá)
const BEQ_DO_BEM = { comunicacao: 'gps', audio_video: 'camera', informatica: 'informatica', maquinas: 'equip_medicao', estruturas: 'mobiliario_campo', mobiliario: 'mobiliario_campo', veiculos: 'embarcacao' }
// bem: o que chegou do Patrimônio. Marca, modelo, série, plaqueta e compra vêm dele; categoria daqui, grupo e situação são desta tela.
function beqJanela(e, bem) {
  const ops = (o, v) => Object.entries(o).map(([k, r]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(r)}</option>`).join(''), val = k => esc((e && e[k]) || (bem && (k === 'descricao' ? bem.descricao : bem[PMO_VEM.biomonitor[k]])) || '')
  const trava = k => pmoVem(k, bem, e) ? ` disabled title="${PMO_TRAVA}"` : '', doBem = !!bem || !!pmoDe(e), iguais = bem ? pmoIguais(bem).length : 0
  const fora = beqComMonitor(e)
  const j = imtJanela(e ? 'Editar equipamento' : bem ? 'Completar o cadastro no Biomonitor' : 'Novo equipamento', `${doBem ? `<p class="imt-nota imt-nota-1">${bem ? `${esc(pmoNome(bem))}, ${esc(bem.codigo)}. ` : ''}O que está travado vem do Patrimônio. A correção é feita lá.</p>` : ''}${imtRot('eq-descricao', 'O que é')}<input class="form-control" id="eq-descricao" placeholder="Ex.: GPS Garmin eTrex 22x" value="${val('descricao')}">
    <div class="imt-2col"><div>${imtRot('eq-categoria', 'Categoria')}<select class="form-control" id="eq-categoria">${ops(BEQ_CATEGORIA, (e && e.categoria) || (bem && BEQ_DO_BEM[bem.categoria]) || 'outro')}</select></div>
      <div>${imtRot('eq-grupo', 'Grupo de monitoramento')}<select class="form-control" id="eq-grupo"><option value="">Escolha…</option>${BEQ.grupos.map(g => `<option value="${esc(g.id)}"${e && e.grupo_id === g.id ? ' selected' : ''}>${esc(g.nome)}</option>`).join('')}${e && e.grupo_id && !BEQ.grupos.some(g => g.id === e.grupo_id) ? `<option value="${esc(e.grupo_id)}" selected>${esc(e.grupo_nome || 'Grupo desativado')}</option>` : ''}</select></div>
      <div>${imtRot('eq-marca', 'Marca', !trava('marca'))}<input class="form-control" id="eq-marca" value="${val('marca')}"${trava('marca')}></div>
      <div>${imtRot('eq-modelo', 'Modelo', !trava('modelo'))}<input class="form-control" id="eq-modelo" value="${val('modelo')}"${trava('modelo')}></div>
      <div>${imtRot('eq-numero-serie', 'Nº de série', !trava('numero_serie'))}<input class="form-control" id="eq-numero-serie" value="${val('numero_serie')}"${trava('numero_serie')}></div>
      <div>${imtRot('eq-plaqueta', 'Plaqueta de patrimônio', !trava('plaqueta'))}<input class="form-control" id="eq-plaqueta" value="${val('plaqueta')}"${trava('plaqueta')}></div>
      <div>${imtRot('eq-data-aquisicao', 'Comprado em', !trava('data_aquisicao'))}<input class="form-control" type="date" id="eq-data-aquisicao" value="${val('data_aquisicao')}"${trava('data_aquisicao')}></div>
      ${doBem ? '' : `<div>${imtRot('eq-fornecedor', 'Fornecedor', true)}<input class="form-control" id="eq-fornecedor" value="${val('fornecedor')}"></div>`}</div>
    <div class="imt-2col" id="eq-espec"></div>
    ${imtRot('eq-foto', 'Foto', true)}<input class="form-control" type="file" accept="image/*" id="eq-foto"><div id="eq-foto-previa" class="beq-previa">${e && e.foto_url ? `<img ${_imtFoto(e.foto_url)} alt="Foto atual">` : ''}</div>
    ${fora ? `<p class="imt-nota">Está com ${esc(e.com_monitor || 'um monitor')}. Registre a devolução antes de mudar a situação.</p>` : `${imtRot('eq-status', 'Situação')}<select class="form-control" id="eq-status">${ops({ ...(e && pmoConserto(e) ? {} : { disponivel: 'Disponível' }), manutencao: 'Em manutenção', ...(e && pmoSemBaixa(e) ? {} : { baixado: 'Baixado' }) }, (e && e.status) || 'disponivel')}</select>`}
    ${imtRot('eq-observacoes', 'Observação', true)}<textarea class="form-control" id="eq-observacoes" rows="2">${val('observacoes')}</textarea>
    ${iguais ? `<label class="imt-check"><input type="checkbox" id="eq-todos" checked> <span>Cadastrar também ${iguais === 1 ? 'o outro igual' : `os outros ${iguais} iguais`}, com os mesmos dados</span></label>` : ''}
    ${e ? '' : '<p class="imt-nota">O código é criado sozinho.</p>'}`, 'Salvar', 640)
  j.ok.id = 'btn-salvar-equip'
  const $ = s => j.el.querySelector('#eq-' + s), v = s => $(s).value.trim() || null
  const espec = () => {
    const antes = Object.fromEntries([...j.el.querySelectorAll('[data-espec]')].map(i => [i.dataset.espec, i.value])), base = (e && e.especificacoes) || {}
    $('espec').innerHTML = (BEQ_ESPEC[$('categoria').value] || []).map(([k, r]) => `<div>${imtRot('eq-e-' + k, r, true)}<input class="form-control" id="eq-e-${k}" data-espec="${k}" value="${esc(antes[k] ?? base[k] ?? '')}"></div>`).join('')
  }
  $('categoria').addEventListener('change', espec); espec()
  imtAssinar(j.el)
  $('foto').addEventListener('change', () => { const f = $('foto').files[0]; $('foto-previa').innerHTML = f ? `<img src="${URL.createObjectURL(f)}" alt="Foto escolhida">` : '' })

  let foto = null   // já enviada: tentar salvar de novo não manda a mesma foto outra vez
  j.ok.addEventListener('click', async () => {
    if (!v('descricao') || !v('grupo')) { toast('Diga o que é e escolha o grupo.', 'warning'); return }
    let id = e && e.id
    if (!await imtGravar(j.ok, async () => {
      const arq = $('foto').files[0]
      if (arq && (!foto || foto.arq !== arq)) {
        const f = typeof otimizarFoto === 'function' ? await otimizarFoto(arq) : arq
        const ext = typeof fotoExtDoTipo === 'function' ? fotoExtDoTipo(f) : (arq.name.split('.').pop() || 'jpg').toLowerCase()
        const caminho = `equipamentos/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`
        const { error } = await db.storage.from('biomonitor-fotos').upload(caminho, f, { contentType: f.type })
        if (error) return { error }
        foto = { arq, url: db.storage.from('biomonitor-fotos').getPublicUrl(caminho).data.publicUrl }
      }
      const dados = {
        descricao: v('descricao'), categoria: v('categoria'), grupo_id: v('grupo'), marca: v('marca'), modelo: v('modelo'), numero_serie: v('numero-serie'), plaqueta: v('plaqueta'),
        data_aquisicao: v('data-aquisicao'), ...(doBem ? {} : { fornecedor: v('fornecedor') }), observacoes: v('observacoes'),
        especificacoes: Object.fromEntries([...j.el.querySelectorAll('[data-espec]')].map(i => [i.dataset.espec, i.value.trim()]).filter(([, x]) => x)),
        ...(fora ? {} : { status: v('status') }),   // com o monitor: a situação é da cautela, nunca do cadastro
        ...(arq ? { foto_url: foto.url } : {}),
      }
      if (e) return imtMudar('biomonitor_equipamentos', e.id, dados)
      const criar = async x => { const { data, error } = await db.from('biomonitor_equipamentos').insert(x).select('id').single(); return { id: data && data.id, error } }
      const r = bem ? await pmoGravar(bem, iguais && $('todos').checked, dados, criar) : await criar(dados)
      id = r.id
      if (r.aviso) toast(r.aviso, 'warning')
      return { error: r.error }
    }, 'Equipamento salvo.')) return
    j.fechar()
    beqCarregar(id)
  })
}

if (typeof module !== 'undefined') module.exports = { beqPasso, beqPrazo, beqJuntar, beqItens }
