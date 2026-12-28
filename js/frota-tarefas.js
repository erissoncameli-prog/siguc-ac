// Frota — Avisos do transporte (até 28/12/2026, "Minhas Tarefas"; o nome do arquivo ficou): os avisos do transporte que chegaram para a própria pessoa (notificacoes, tipo 'frota').
// Lista, filtros e detalhe são da peça comum (js/lista-detalhe.js).

const FTA = { lista: [], tela: null }

const FTA_ASSUNTO = {
  viagem_solicitada: 'Pedido de viagem', viagem_aprovada: 'Viagem aprovada', viagem_recusada: 'Viagem recusada', viagem_direta: 'Viagem sem agendamento',
  viagem_iniciada: 'Viagem começou', viagem_concluida: 'Viagem concluída', viagem_nao_realizada: 'Viagem não aconteceu', lembrete_viagem: 'Lembrete de viagem',
  manutencao: 'Manutenção', defeito: 'Defeito no veículo', vencimento: 'Documento ou CNH vencendo', sla_atrasado: 'Sem resposta no prazo',
}
const FTA_PASSOS = {
  nova:      { rotulo: 'Novos',      curto: 'Novos',      dica: 'Ainda não vistos' },
  vista:     { rotulo: 'Já vistos',  curto: 'Já vistos',  dica: 'Conclua o que já resolveu' },
  concluida: { rotulo: 'Concluídos', curto: 'Concluídos' },
}
const ftaPasso = n => n.status === 'resolvida' ? 'concluida' : ['gerada', 'enviada'].includes(n.status) ? 'nova' : 'vista'
const _ftaMeta = n => n.meta || {}
const ftaAssunto = n => FTA_ASSUNTO[_ftaMeta(n).subtipo] || 'Aviso'

// Onde o aviso se resolve: [endereço, o que o botão diz]. O mesmo caminho do sino (sinoLink, js/sino.js), já no item certo.
function ftaDestino(n) {
  const m = _ftaMeta(n), ir = (pagina, item) => `${pagina}.html${item ? `?item=${encodeURIComponent(item)}` : ''}`
  if (m.para === 'motorista') return ['frota-app.html', 'Abrir o app da Frota']
  if (m.para === 'solicitante' || (!m.para && ['viagem_aprovada', 'viagem_recusada'].includes(m.subtipo))) return [m.viagem_id ? ir('frota-solicitar', m.viagem_id) : 'frota-solicitar.html?ver=minhas', 'Ver a viagem']
  if (m.subtipo === 'defeito' || m.origem === 'comunicado') return [ir('frota-manutencao', (m.comunicado_id || m.ref_id) && `d:${m.comunicado_id || m.ref_id}`), 'Ver o defeito']
  if (m.subtipo === 'manutencao') return [ir('frota-manutencao', m.plano_id && `p:${m.plano_id}`), 'Ver a revisão']
  if (m.origem === 'abastecimento') return [ir('frota-abastecimentos', m.ref_id), 'Ver o abastecimento']
  if (m.subtipo === 'vencimento') return ['frota-administrar.html#veiculos', 'Ver veículos e motoristas']
  if (m.viagem_id || m.origem === 'viagem') return [ir('frota-viagens', m.viagem_id || m.ref_id), 'Ver a viagem']
  return null
}

const ftaDef = {
  campos: {
    passo: { titulo: 'Situação', valor: ftaPasso, opcoes: FTA_PASSOS },
    assunto: { titulo: 'Assunto', valor: n => _ftaMeta(n).subtipo || 'outro', nome: ftaAssunto, todos: 'Todos' },
  },
  marcas: {}, texto: n => [n.titulo, n.mensagem, ftaAssunto(n)].join(' '),
  antiga: n => n.status === 'resolvida' && Date.now() - Date.parse(n.resolvido_em || n.atualizado_em || n.criado_em) > 30 * 864e5,
  ordenar: l => [...l].sort((a, b) => Date.parse(b.criado_em) - Date.parse(a.criado_em)),
}

async function ftaIniciar() {
  const p = await frmPagina(() => gerarLayout('Avisos do transporte', 'frota-tarefas'), '', () => '<div class="imt-alto"><p class="imt-sub" id="fta-frase"></p></div><div id="fta-lista"></div>')
  if (!p) return
  FTA.eu = p.usuario.id
  FTA.tela = imtCriar({
    id: 'fta', ficha: 'fta-ficha', el: document.getElementById('fta-lista'), chave: 'siguc_frota_tarefas_tela', eu: () => FTA.eu, def: ftaDef, lista: () => FTA.lista, vaziaInteira: true,
    agrupar: { passo: 'Situação', assunto: 'Assunto' },
    textos: {
      lista: 'Lista de avisos', buscar: 'Buscar aviso…', buscarRotulo: 'Buscar aviso', detalhe: 'Detalhe do aviso', todos: 'Todos', semFiltro: 'Nenhum aviso com esses filtros.',
      vazia: () => 'Nenhum aviso para você. O que o transporte mandar aparece aqui.', escolha: 'Escolha um aviso na lista.', detalheVazio: '', naoAchou: 'Aviso não encontrado.',
      antigas: (n, aberto) => aberto ? 'Esconder os antigos' : `Ver os concluídos há mais de 30 dias (${n})`,
    },
    linha: n => ({ titulo: n.titulo, meta: `${esc(ftaAssunto(n))} · ${esc(formatDataHora(n.criado_em))}`, sit: { nova: 'Novo', vista: 'Já visto', concluida: 'Concluído' }[ftaPasso(n)], nivel: { nova: 'info', vista: 'neutro', concluida: 'feito' }[ftaPasso(n)] }),
    buscar: ftaAbrir, cabeca: ftaAssunto,
    topo: n => `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(n.titulo)}</h4><p class="imt-meta">Chegou em ${esc(formatDataHora(n.criado_em))}</p>
      ${n.status === 'resolvida' ? `<p class="imt-det-sit imt-feito">Concluído${n.resolvido_em ? ` em ${esc(formatDataHora(n.resolvido_em))}` : ''}</p>` : ''}${n.mensagem ? `<p class="imt-desc">${esc(n.mensagem)}</p>` : ''}</header>`,
    passo: n => {
      if (n.status === 'resolvida') return null
      const d = ftaDestino(n)
      return d ? { texto: 'Resolva na tela do assunto. Depois, conclua o aviso aqui.', acao: 'ir', rotulo: d[1] } : { texto: 'É só um aviso. Conclua para tirar da lista.', acao: 'concluir', rotulo: 'Concluir' }
    },
    corpo: n => {
      const d = ftaDestino(n), aberta = n.status !== 'resolvida', bt = (a, r) => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${a}">${esc(r)}</button>`
      const outras = d ? bt(aberta ? 'concluir' : 'ir', aberta ? 'Concluir o aviso' : d[1]) : ''
      return outras ? imtSec('Outras ações', `<div class="imt-docs imt-nota-1">${outras}</div>`) : ''
    },
    acao: async (acao, n, b) => {
      if (acao === 'ir') { location.href = ftaDestino(n)[0]; return }
      if (!await imtGravar(b, () => db.rpc('avancar_notificacao', { p_notificacao_id: n.id, p_novo_status: 'resolvida' }), 'Aviso concluído.')) return
      ftaCarregar(imtSeguinte(FTA.tela, n.id))
    },
    aoAbrir: id => imtEndereco({ item: id }), aoFechar: () => imtEndereco({ item: '' }),
  })
  await ftaCarregar(imtLerEndereco().item)
}

async function ftaCarregar(item) {
  const { data, error } = await imtTudo(() => db.from('notificacoes').select('*').eq('destinatario_id', FTA.eu).eq('tipo', 'frota').order('criado_em', { ascending: false }).order('id'))
  if (error) { FTA.tela.erro(`Os avisos não carregaram: ${esc(error.message)}`); return }
  FTA.lista = data
  ftaFrase()
  FTA.tela.desenhar(item)
}
function ftaFrase() {
  const n = p => FTA.lista.filter(x => ftaPasso(x) === p).length
  document.getElementById('fta-frase').textContent = `${imtQtd(n('nova'), 'aviso novo', 'avisos novos')} · ${n('vista')} para concluir`
}

// Abrir é o que marca como vista. O que a própria tela escolheu mostrar (auto) não conta: ninguém clicou.
async function ftaAbrir(id, { auto }) {
  const n = FTA.lista.find(x => x.id === id)
  if (n && !auto && ftaPasso(n) === 'nova') {
    const { error } = await db.rpc('avancar_notificacao', { p_notificacao_id: id, p_novo_status: 'visualizada' })
    if (!error) { n.status = 'visualizada'; ftaFrase(); FTA.tela.pintar() }
  }
  return { data: n || null }
}

if (typeof module !== 'undefined') module.exports = { ftaDestino, ftaPasso }
