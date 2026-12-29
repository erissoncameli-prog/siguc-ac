// Painel de Tarefas — tela da mesa (migrations 448 a 452). Prefixo tf. Lista e ficha na peça comum (js/lista-detalhe.js); rótulos e frases em
// js/tarefas.js; criar, editar e anexar em js/tarefas-form.js; reunião, presença e agenda em js/tarefas-reuniao.js; comunicados em js/tarefas-comunicados.js;
// o painel da aba Reuniões em js/reunioes-tela.js. Quem vê e quem pode o quê é decidido no banco: a tela só deixa de
// oferecer o que ele recusaria.

// aba: a que está aberta · modo: em Tarefas, 'lista' ou 'quadro' · rascunho: comentário começado, por tarefa
const TF = { lista: [], apoio: null, eu: null, tela: null, abas: null, aba: '', modo: 'lista', rascunho: new Map() }
const tfRpc = (nome, dados) => db.rpc(nome, dados).then(r => r.error ? { ...r, error: { ...r.error, message: String(r.error.message || r.error).replace(/^tarefa:\s*/, '') } } : r)

async function tfIniciar() {
  const usuario = await carregarUsuario()
  if (!usuario) { location.href = '../index.html'; return }
  const entra = (appState.permissoes || {}).tarefas !== 'sem_acesso'
  document.getElementById('app').innerHTML = `${gerarLayout('Tarefas e Reuniões', 'tarefas')}<div class="fade-in">${!entra ? '<p class="alert alert-danger">Seu acesso ainda não inclui o Painel de Tarefas.</p>'
    : imtAbasHTML('tf', 'Partes da tela', [{ id: 'tarefas', rotulo: 'Tarefas', icone: 'list' }, { id: 'agenda', rotulo: 'Agenda', icone: 'calendar' }, { id: 'reunioes', rotulo: 'Reuniões', icone: 'users' }, { id: 'comunicados', rotulo: 'Comunicados', icone: 'megaphone' }])}</div></div></div></div>`
  carregarLogosSidebar()
  if (!entra) return
  TF.eu = usuario.id
  document.getElementById('tf-tarefas').innerHTML = '<div id="tf-lista"></div><div id="tf-quadro" hidden></div>'
  document.querySelector('.imt-alto').insertAdjacentHTML('afterend', `<div class="tf-sob" id="tf-sob"><div class="tf-ver" id="tf-ver" role="group" aria-label="Como ver as tarefas">${[['lista', 'Lista'], ['quadro', 'Quadro']].map(([k, r]) => `<button type="button" data-tf-modo="${k}">${r}</button>`).join('')}</div></div>`)
  document.getElementById('tf-sob').append(document.getElementById('tf-frase'))
  TF.tela = imtCriar({
    id: 'tar', ficha: 'tf-ficha', el: document.getElementById('tf-lista'), acoes: document.getElementById('tf-acoes'), chave: 'siguc_tarefas_tela', eu: () => TF.eu,
    def: tarDef(imtDia), lista: () => TF.lista, fichaLarga: true, vaziaInteira: true, agrupar: { vez: 'De quem é a vez', prazo: 'Prazo', situacao: 'Situação', setor: 'Setor' },
    textos: {
      lista: 'Lista de tarefas', buscar: 'Buscar tarefa ou pessoa…', buscarRotulo: 'Buscar tarefa', detalhe: 'Tarefa', todos: 'Todas',
      semFiltro: 'Nenhuma tarefa com esses filtros.', escolha: 'Escolha uma tarefa na lista.', detalheVazio: '', naoAchou: 'Tarefa não encontrada ou fora do seu acesso.',
      antigas: (n, mostrando) => mostrando ? 'Esconder as encerradas' : `Mostrar ${n === 1 ? 'a encerrada' : `as ${n} encerradas`}`,
      vazia: () => `Nenhuma tarefa por aqui.${TF.apoio && TF.apoio.cria ? ' Crie a primeira, para você ou para um colega, ou marque uma reunião.' : ' Elas aparecem quando alguém passa uma para você.'}`,
    },
    topoAcoes: estreita => (!estreita && TF.apoio && TF.apoio.tipos_edita ? `<button type="button" class="btn btn-secondary" data-tf="tipos">${bico('list')} Tipos</button>` : '')
      + (!TF.apoio || !TF.apoio.cria ? '' : estreita ? `<button type="button" class="imt-cab-b" data-tf="nova-reuniao" aria-label="Nova reunião">${bico('calendar')}</button><button type="button" class="imt-cab-b" data-tf="nova" aria-label="Nova tarefa">${bico('plus')}</button>` : tfBotoesNovos()),
    linha: tfLinha, buscar: tfBuscar, cabeca: d => d.codigo, topo: tfTopo, corpo: tfCorpo,
    passo: d => { const p = tarPasso(d, TF.eu); return p && { ...p, html: p.outra ? `<button type="button" class="btn btn-secondary tf-outra" data-imt-acao="${p.outra.acao}">${esc(p.outra.rotulo)}</button>` : '' } },
    acao: (a, d, b) => tfAcao(a, d, b), clique: tfClique, aoDesenhar: tfAoDesenhar,
    aoAbrir: id => imtEndereco({ item: id }), aoFechar: () => imtEndereco({ item: '' }), aoFiltrar: () => { tfQuadro(); tfAgenda() },
  })
  tcCriar()
  TF.abas = imtAbas(document.querySelector('.fade-in'), (id, perguntar) => {
    if (perguntar) return Promise.all([TF.tela.podeDescartar(), TC.tela.podeDescartar()]).then(l => l.every(Boolean))
    TF.aba = id
    tfMostrar()
  })
  // o botão é da aba Tarefas, mas leva até ela de qualquer outra: é por ele que a Ajuda chega à lista e ao quadro
  document.getElementById('tf-ver').addEventListener('click', async ev => { const b = ev.target.closest('button'); if (b && (TF.modo === b.dataset.tfModo || await TF.tela.podeDescartar())) tfIr('tarefas', b.dataset.tfModo) })
  for (const aba of ['quadro', 'agenda']) document.getElementById('tf-' + aba).addEventListener('click', async ev => {
    const b = ev.target.closest('[data-tf-abrir]'), a = ev.target.closest('[data-tf]')
    if (b) tfAbrirNaLista(b.dataset.tfAbrir); else if (a && a.dataset.tf === 'limpar') TF.tela.filtrar({})
    else if (a) tfClique(ev)
  })
  const { ver, item, comunicado } = imtLerEndereco()
  if (ver === 'quadro' && !item) TF.modo = 'quadro'
  await TF.abas.ir(comunicado ? 'comunicados' : item ? 'tarefas' : ver)
  await Promise.all([tfCarregar(item), tcCarregar(comunicado)])
}
// O que aparece: a aba e, em Tarefas, a lista ou o quadro. No endereço, o quadro é ?ver=quadro, como sempre foi.
function tfMostrar() {
  const tarefas = TF.aba === 'tarefas', lista = tarefas && TF.modo === 'lista', el = id => document.getElementById(id)
  el('tf-lista').hidden = !lista; el('tf-quadro').hidden = lista || !tarefas
  el('tf-ver').hidden = !tarefas; el('tf-sob').hidden = TF.aba === 'reunioes'   // o painel tem a frase dele
  el('tf-ver').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tfModo === TF.modo)))
  if (tarefas && !lista) imtEndereco({ ver: 'quadro' })
  TF.tela.mostrar(lista); TC.tela.mostrar(TF.aba === 'comunicados')
  tfQuadro(); tfAgenda()
  if (TF.aba === 'reunioes') reMostrar()
}
async function tfIr(aba, modo = TF.modo) {
  const antes = TF.modo
  TF.modo = modo
  if (await TF.abas.ir(aba)) return true
  TF.modo = antes   // havia algo digitado e a pessoa ficou
  return false
}
// Do quadro, da agenda ou do painel de reuniões para a ficha
async function tfAbrirNaLista(id) {
  if (!(await tfIr('tarefas', 'lista'))) return
  tfComEncerradas(id)
  TF.tela.pintar()
  TF.tela.abrir(id)
}
// encerrada fica fora da lista até pedir: quem chegou por ela precisa vê-la marcada
const tfComEncerradas = id => { if (TF.lista.some(d => d.id === id && tarEncerrada(d))) TF.tela.filtro.todas = true }
const tfBotoesNovos = () => `<button type="button" class="btn btn-secondary" data-tf="nova-reuniao">${bico('calendar')} Nova reunião</button><button type="button" class="btn btn-primary" data-tf="nova">${bico('plus')} Nova tarefa</button>`

async function tfCarregar(item) {
  if (TF.apoio) RE.velho = true   // tarefa ou reunião nova muda o painel de reuniões: ele relê quando a aba abrir
  const [l, a] = await Promise.all([tfRpc('tarefas_lista'), TF.apoio ? { data: TF.apoio } : tfRpc('tarefa_apoio')])
  if (l.error || a.error) { TF.tela.erro(`As tarefas não carregaram: ${esc((l.error || a.error).message)}`); return }
  TF.lista = l.data || []; TF.apoio = a.data
  tfFrase()
  if (item) tfComEncerradas(item)
  TF.tela.desenhar(item)
  tfQuadro(); tfAgenda()
}
// Depois de uma ação na ficha: relê a lista e a mesma tarefa, sem voltar ao topo
async function tfReler(id, foco) {
  const { data } = await tfRpc('tarefas_lista')
  if (data) TF.lista = data
  RE.velho = true
  tfFrase()
  tfComEncerradas(id)
  TF.tela.pintar()
  await TF.tela.abrir(id, { manter: true })
  const alvo = foco && document.querySelector(`#tf-ficha ${foco}`)
  if (alvo) alvo.focus({ preventScroll: true })
}
function tfFrase() {
  const { sua, venceu, reunioes, aprovar } = tarResumo(TF.lista, imtDia())
  const partes = [sua && `${tarQtd(sua, 'tarefa', 'tarefas')} na sua vez${venceu ? ` (${tarQtd(venceu, 'vencida', 'vencidas')})` : ''}`, reunioes && `${tarQtd(reunioes, 'reunião', 'reuniões')} esperando você`, aprovar && `${aprovar} para você aprovar`].filter(Boolean)
  document.getElementById('tf-frase').textContent = partes.length ? `${partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}` : partes[0]}.` : 'Nada esperando por você agora.'
  imtContar('tf-n-tarefas', sua + reunioes + aprovar, 'Esperando você')
}

function tfLinha(d) {
  const hoje = imtDia(), s = tarSit(d), faixa = tarFaixa(d, hoje), meu = d.responsaveis.some(p => p.id === TF.eu)
  const quem = tarReuniao(d) ? `Reunião · ${d.criador && d.criador.id === TF.eu ? 'você organiza' : `com ${tarNome(d.criador, TF.eu)}`}` : meu ? (d.criador && d.criador.id === TF.eu ? 'Só sua' : `De ${tarNome(d.criador, TF.eu)}`) : `Com ${tarCurto(d.responsaveis, TF.eu)}`
  return { nome: d.titulo, titulo: d.titulo, meta: `${d.prioridade === 'urgente' && !tarEncerrada(d) ? '<b class="imt-erro">Urgente</b> · ' : ''}${esc(quem)}${d.setor ? ` · ${esc(d.setor)}` : ''}`, sit: s.rotulo, nivel: s.nivel,
    extra: `<span class="${faixa === 'venceu' ? 'imt-erro' : ''}">${esc(tarPrazoTexto(d, hoje))}</span>` }
}

// ── Quadro: as mesmas tarefas e os mesmos filtros da lista, em colunas ──
function tfQuadro() {
  const el = document.getElementById('tf-quadro')
  if (!el || el.hidden || !TF.apoio) return
  const hoje = imtDia(), abertas = TF.lista.filter(d => !tarEncerrada(d) && !tarReuniao(d)), f = { ...TF.tela.filtro, eu: TF.eu, todas: false }, l = tarDef(imtDia).ordenar(imtFiltrar(tarDef(imtDia), abertas, f))
  el.innerHTML = `<div class="tf-quadro-topo">${l.length === abertas.length ? `<span>${tarQtd(l.length, 'tarefa aberta', 'tarefas abertas')}</span>` : `<span>${l.length} de ${abertas.length}, com os filtros da lista</span><button type="button" class="btn btn-sm btn-secondary" data-tf="limpar">Limpar filtros</button>`}
    ${TF.apoio.cria ? `<div class="tf-novos">${tfBotoesNovos()}</div>` : ''}</div>
    <div class="tf-quadro">${TAR_QUADRO.map(s => {
      const c = l.filter(d => d.situacao === s)
      return `<section class="imt-col" aria-label="${TAR_SITUACAO[s].rotulo}"><h3 class="tf-col-tit"><span>${TAR_SITUACAO[s].rotulo}</span><span class="imt-n">${c.length}</span></h3>${c.map(d => {
        const faixa = tarFaixa(d, hoje)
        return `<button type="button" class="tf-cartao" data-tf-abrir="${esc(d.id)}"><b>${esc(d.titulo)}</b><span>${d.prioridade === 'urgente' ? '<b class="imt-erro">Urgente</b> · ' : ''}${esc(tarMaiuscula(tarCurto(d.responsaveis, TF.eu)))}</span>
          <span class="${faixa === 'venceu' ? 'imt-erro' : ''}">${esc(tarMaiuscula(tarPrazoTexto(d, hoje)))}${d.itens ? ` · ${d.feitos} de ${d.itens} ${d.itens === 1 ? 'subtarefa' : 'subtarefas'}` : ''}</span></button>`
      }).join('') || '<p class="imt-nota">Nenhuma.</p>'}</section>`
    }).join('')}</div>`
}

// ── Ficha ───────────────────────────────────────────────────────────
async function tfBuscar(id) {
  const r = await tfRpc('tarefa_detalhe', { p_tarefa: id })
  // o nome do assunto vem pelas regras do módulo dele: quem não vê o assunto não lê o título
  if (r.data && r.data.assunto_id) { const a = await tfRpc('tarefa_assuntos', { p_tipo: r.data.assunto_tipo, p_id: r.data.assunto_id }); r.data.assunto = (a.data || [])[0] || null }
  return r
}

function tfTopo(d) {
  const s = tarSit(d), hoje = imtDia(), venceu = tarFaixa(d, hoje) === 'venceu'
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(d.titulo)}</h4>
    <p class="imt-meta">${tarReuniao(d) ? `Reunião organizada por ${esc(tarNome(d.criador, TF.eu))}` : `De ${esc(tarNome(d.criador, TF.eu))} para ${esc(tarNomes(d.responsaveis, TF.eu))}`}${d.setor ? ` · ${esc(d.setor)}` : ''}</p>
    <p class="imt-det-sit"><span class="imt-${s.nivel}">${s.rotulo}</span>${d.prioridade === 'urgente' ? ', <span class="imt-erro">urgente</span>' : ''} · <span class="${venceu ? 'imt-erro' : 'imt-neutro'}">${esc(tarPrazoTexto(d, hoje))}</span></p></header>`
}

function tfCorpo(d) {
  const a = TAR_ASSUNTO[d.assunto_tipo], quando = c => `${esc(c.autor)} · ${imtDataHora(c.criado_em)}`
  const arquivo = x => `<button type="button" class="btn btn-sm btn-secondary" data-tf-arquivo="${esc(x.caminho)}">${bico('paperclip')} ${esc(x.nome)}</button>`
  const assunto = a ? (d.assunto ? (a.abre ? `<a class="imt-link" href="${esc(a.abre(d.assunto_id))}">${esc(d.assunto.nome)}</a>` : esc(d.assunto.nome)) + `<br><span class="imt-meta">${a.rotulo}</span>` : `${a.rotulo} <span class="imt-meta">(fora do seu acesso)</span>`) : ''
  const itens = d.subtarefas.map(i => {
    const de = [i.responsavel && tarMaiuscula(tarNome(i.responsavel, TF.eu)), i.feito_em ? `feita em ${tarDia(tarLocal(i.feito_em), imtDia())}` : i.prazo && `até ${tarDia(i.prazo, imtDia())}`].filter(Boolean).join(' · ')
    return `<li><label class="tf-item"><input type="checkbox" data-tf-item="${esc(i.id)}"${i.feito_em ? ' checked' : ''}${i.pode ? '' : ' disabled'}><span><span class="tf-item-txt">${esc(i.texto)}</span>${de ? `<span class="imt-meta">${esc(de)}</span>` : ''}</span></label>
      ${d.pode.editar ? `<button type="button" class="btn btn-sm btn-ghost" data-tf-mudar="${esc(i.id)}" aria-label="Mudar a subtarefa: ${esc(i.texto)}">${bico('edit')}</button>` : ''}</li>`
  }).join('')
  const reuniao = tarReuniao(d), subtarefas = d.subtarefas.length || (d.pode.editar && !reuniao) ? imtSec(d.itens ? `Subtarefas (${d.feitos} de ${d.itens})` : 'Subtarefas', `${itens ? `<ul class="tf-itens">${itens}</ul>` : ''}
    ${d.pode.editar ? `<form class="tf-incluir" data-tf-form="item"><input class="form-control" id="tf-item-novo" maxlength="200" placeholder="Nova subtarefa" aria-label="Nova subtarefa"><button type="submit" class="btn btn-secondary">Incluir</button></form>` : ''}`) : ''
  const conversa = d.conversa.filter(c => c !== trDecisao(d)).map(c => {
    const anexos = d.anexos.filter(x => x.comentario_id === c.id)
    return `<li><p class="imt-meta">${quando(c)}${TAR_CONVERSA[c.tipo] ? ` · <b>${TAR_CONVERSA[c.tipo]}</b>` : ''}</p><p class="tf-fala">${esc(c.texto)}</p>${anexos.length ? `<div class="imt-docs">${anexos.map(arquivo).join('')}</div>` : ''}</li>`
  }).join('')
  const opcoes = tarOutras(d, TF.eu, TF.apoio.cria).map(o => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${o.acao}">${bico(o.icone)} ${esc(o.rotulo)}</button>`).join('')
  return `<div class="imt-resto">${reuniao ? trCorpo(d) : ''}${d.descricao ? imtSec('Detalhes', `<p class="tf-fala">${esc(d.descricao)}</p>`) : ''}${subtarefas}${tfGeradas(d)}
    ${imtSec('Conversa', `${conversa ? `<ul class="tf-conversa">${conversa}</ul>` : ''}
      <form class="tf-comentar" data-tf-form="comentar"><textarea id="tf-comentario" class="form-control" rows="2" maxlength="4000" placeholder="Escreva um comentário" aria-label="Comentário"></textarea>
        ${tfArquivosHTML('tf-com-arq')}<button type="submit" class="btn btn-secondary">Comentar</button></form>`)}</div>
    <div class="imt-lado">${imtSec('Dados', imtDl([
      ...(reuniao ? trDados(d) : [['Tipo', esc(d.tipo_nome)], ...tfDadosTipo(d)]), ['Nasceu de', d.origem ? tfLigacao(d.origem) : ''], ['Unidade', esc(d.uc || '')], ['Assunto', assunto], ['Acompanha', !reuniao && d.observadores.length ? esc(tarMaiuscula(tarNomes(d.observadores, TF.eu))) : ''],
      ['Quem vê', d.restrita ? 'Só quem está nela e o Super Admin' : `Quem está nela, ${d.setor ? `o setor ${esc(d.setor)}, a chefia dele ` : ''}e o Super Admin`]]))}
    ${imtSec('Arquivos', `${d.anexos.length ? `<ul class="tf-arquivos">${d.anexos.map(x => `<li>${arquivo(x)}${x.pode ? `<button type="button" class="btn btn-sm btn-ghost" data-tf-tirar="${esc(x.id)}" aria-label="Tirar o arquivo ${esc(x.nome)}">${bico('trash')}</button>` : ''}</li>`).join('')}</ul>` : ''}
      ${tarEncerrada(d) ? (d.anexos.length ? '' : '<p class="imt-nota imt-nota-1">Nenhum arquivo.</p>') : tfArquivosHTML('tf-arq', 'Anexar arquivo')}`)}
    ${imtSec('Mais opções', `<div class="imt-docs tf-opcoes">${opcoes}</div>`)}
    <details class="imt-sec tf-historico"><summary>${bico('chevron-right')}Histórico (${d.historico.length})</summary><ol class="imt-evs">${d.historico.map(e => `<li class="imt-ev"><div class="imt-ev-quando">${imtDataHora(e.criado_em)}</div><div class="imt-ev-txt">${esc(e.autor)} ${esc(e.texto)}${e.motivo ? `.<br>Motivo: ${esc(e.motivo)}` : ''}</div></li>`).join('')}</ol></details></div>`
}

// O que o tipo pediu (diligência: para quem foi, documento, quando responderam)
const tfDadosTipo = d => (d.campos || []).map(c => { const v = d.dados[c.chave]; return [esc(c.rotulo), !v ? '' : c.tipo === 'date' ? tarDia(v, imtDia()) : c.tipo === 'url' ? `<a class="imt-link" href="${esc(v)}" target="_blank" rel="noopener">${esc(v)}</a>` : esc(v)] })
const tfLigacao = x => `<button type="button" class="imt-link tf-ligacao" data-tf-abrir="${esc(x.id)}">${esc(x.codigo)} · ${esc(x.titulo)}</button>`
// As atividades que nasceram desta, com a situação de cada uma
const tfGeradas = d => d.geradas && d.geradas.length ? imtSec('Criadas a partir desta', `<ul class="tf-lista">${d.geradas.map(g => { const s = tarSit(g); return `<li>${tfLigacao(g)}<span class="imt-meta"><span class="imt-${s.nivel}">${s.rotulo}</span> · ${esc(tarReuniao(g) ? '' : tarCurto(g.responsaveis, TF.eu) + ' · ')}${esc(tarPrazoTexto(g, imtDia()))}</span></li>` }).join('')}</ul>`) : ''

// Liga o que a ficha nova precisa: o comentário começado volta, os formulários gravam, o arquivo escolhido sobe.
function tfAoDesenhar(ficha) {
  const d = TF.tela.det, campo = ficha.querySelector('#tf-comentario'), guardado = TF.rascunho.get(d.id)
  if (guardado) campo.value = guardado
  campo.addEventListener('input', () => TF.rascunho.set(d.id, campo.value))
  ficha.querySelectorAll('[data-tf-form]').forEach(f => f.addEventListener('submit', ev => { ev.preventDefault(); tfEnviarForm(f.dataset.tfForm, f, d) }))
  const solto = ficha.querySelector('#tf-arq')
  if (solto) solto.addEventListener('change', () => tfAnexarSolto(d, solto))
  const com = ficha.querySelector('#tf-com-arq')
  com.addEventListener('change', () => tfArquivosNomes(com))
  ficha.querySelectorAll('[data-tf-item]').forEach(c => c.addEventListener('change', () => tfMarcar(d, c.dataset.tfItem, c.checked ? 'feita' : 'desfazer', c)))
}

async function tfEnviarForm(qual, form, d) {
  const b = form.querySelector('[type=submit]')
  if (qual === 'item') {
    const c = form.querySelector('input'), texto = c.value.trim()
    if (!texto) { c.focus(); return }
    if (await imtGravar(b, () => tfRpc('tarefa_item_salvar', { p_tarefa: d.id, p_item: null, p_texto: texto, p_responsavel: null, p_prazo: null }), 'Subtarefa incluída.')) tfReler(d.id, '#tf-item-novo')
    return
  }
  const c = form.querySelector('textarea'), arquivos = form.querySelector('[type=file]')
  if (!c.value.trim()) { toast(arquivos.files.length ? 'Escreva algo junto com o arquivo.' : 'Escreva o comentário.', 'warning'); c.focus(); return }
  if (await tfGravarCom(b, d.id, arquivos, () => tfRpc('tarefa_comentar', { p_tarefa: d.id, p_texto: c.value }), 'Comentário enviado.')) { TF.rascunho.delete(d.id); tfReler(d.id, '#tf-comentario') }
}

async function tfMarcar(d, item, acao, campo) {
  if (campo) campo.disabled = true
  const { error } = await tfRpc('tarefa_item_marcar', { p_item: item, p_acao: acao })
  if (error) { toast('Não foi salvo: ' + error.message, 'error'); if (campo) { campo.disabled = false; campo.checked = !campo.checked } return }
  tfReler(d.id, `[data-tf-item="${item}"]`)
}

function tfClique(ev) {
  const t = ev.target.closest('[data-tf],[data-tf-arquivo],[data-tf-mudar],[data-tf-tirar],[data-tf-abrir],[data-tr]')
  if (!t) return
  const d = TF.tela.det, ds = t.dataset
  if (ds.tf === 'nova') tfNova()
  else if (ds.tf === 'nova-reuniao') tfNova(true)
  else if (ds.tf === 'mes') tfIrMes(+ds.n)
  else if (ds.tfAbrir) TF.tela.abrir(ds.tfAbrir)
  else if (ds.tr) trClique(ds.tr, d, t)
  else if (ds.tf === 'tipos') tfTipos()
  else if (ds.tfArquivo) tfAbrirArquivo(ds.tfArquivo, t)
  else if (ds.tfMudar) tfMudarItem(d, d.subtarefas.find(i => i.id === ds.tfMudar))
  else if (ds.tfTirar) tfTirarArquivo(d, ds.tfTirar, t)
}

// ── Ações ───────────────────────────────────────────────────────────
async function tfAcao(a, d, b) {
  if (a === 'link') { imtCopiar(`${location.origin}${location.pathname}?item=${d.id}`, b); return }
  if (a === 'editar') { tfEditar(d); return }
  if (a === 'prazo') { tfMudarPrazo(d); return }
  if (a === 'minha-parte') { tfMarcar(d, d.subtarefas.find(i => !i.feito_em && i.responsavel && i.responsavel.id === TF.eu).id, 'feita'); return }
  if (a === 'cobrar') {
    const c = document.getElementById('tf-comentario')
    if (!c.value.trim()) { c.value = 'Como está esta tarefa? '; TF.rascunho.set(d.id, c.value) }
    c.focus(); c.setSelectionRange(c.value.length, c.value.length); c.scrollIntoView({ block: 'center' })
    return
  }
  if (a === 'gerar-tarefa' || a === 'gerar-reuniao') { tfNova(a === 'gerar-reuniao', tfDaOrigem(d, a === 'gerar-reuniao')); return }
  if (TR_ACAO[a]) { TR_ACAO[a](d, b); return }
  if (a === 'comecar') { if (await imtGravar(b, () => tfRpc('tarefa_situacao', { p_tarefa: d.id, p_acao: 'comecar' }), 'Tarefa começada.')) tfReler(d.id); return }
  const x = (tarReuniao(d) && TAR_ACAO_REUNIAO[a]) || TAR_ACAO[a]
  const j = TF.tela.formulario(x.titulo, `${imtRot('tf-texto', x.campo, x.opcional)}<textarea id="tf-texto" class="form-control" rows="3" maxlength="4000"></textarea>${x.arquivos ? tfArquivosHTML('tf-ac-arq') : ''}`, x.ok, x.perigo)
  const arq = j.el.querySelector('[type=file]')
  if (arq) arq.addEventListener('change', () => tfArquivosNomes(arq))
  j.ok.addEventListener('click', async () => {
    if (await tfGravarCom(j.ok, d.id, arq, () => tfRpc('tarefa_situacao', { p_tarefa: d.id, p_acao: a, p_texto: j.el.querySelector('#tf-texto').value }), x.certo)) { j.fechar(); tfReler(d.id) }
  })
}
