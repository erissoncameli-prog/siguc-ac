// Patrimônio — Controle de bens, tela da mesa (migrations 463, 467 e 470). Prefixo pat. Lista e ficha na peça comum (js/lista-detalhe.js), formulários em
// js/cadastro.js, rótulos e frases em js/patrimonio.js, entrada pela nota em js/patrimonio-entrada.js, ocorrência, conserto e baixa em js/patrimonio-aviso.js e js/patrimonio-baixa.js, PDF, Excel e etiquetas em js/patrimonio-arquivos.js.
// Quem vê e quem pode o quê é decidido no banco: a tela só deixa de oferecer o que ele recusaria.

const PAT = { d: null, itens: null, pessoas: null, tela: null, abas: null }
const patGere = () => !!(PAT.d && PAT.d.eu.gere)
const patLinhas = () => [...patLinhasEntregas(PAT.d.entregas, PAT.d.projetos), ...patLinhasPlano(PAT.d.plano), ...patLinhasAvulsas(PAT.d.avulsos), ...PAT.d.bens]
const patLocais = () => PAT.d.locais.filter(l => l.ativo).map(l => l.nome)
// Lugar escrito: o que já existe ou um novo
async function patLocalId(nome) {
  const l = PAT.d.locais.find(x => imtNorm(x.nome).trim() === imtNorm(nome).trim())
  if (l) return l.id
  const { data, error } = await patRpc('pat_local_salvar', { p_id: null, p_nome: nome, p_uc: null })
  if (error) throw error
  PAT.d.locais.push({ id: data, nome: String(nome).trim(), uc_id: null, ativo: true })
  return data
}
const PAT_LOCAL = { k: 'local', r: 'Onde vai ficar', obr: true, sug: () => patLocais(), dica: 'Escolha um lugar da lista ou escreva um novo.' }

// O adesivo lido por quem não entrou: a página sem conta pede ajuda à TI ou leva ao login e de volta à ficha. Só um número SEMA-000000 passa.
const patSemEntrar = bem => { const n = patCodigo(bem); return n ? `chamado-qr.html?e=${n}` : '../index.html' }
async function patIniciar() {
  const usuario = await carregarUsuario()
  if (!usuario) { location.href = patSemEntrar(imtLerEndereco().bem); return }
  const casca = miolo => { document.getElementById('app').innerHTML = `${gerarLayout('Controle de bens', 'patrimonio')}<div class="fade-in">${miolo}</div></div></div></div>`; carregarLogosSidebar() }
  casca(skeletonBlocoHTML(8))
  const { data, error } = await patRpc('pat_dados')
  if (error) { casca(`<p class="alert alert-danger">${esc(error.message)}</p>`); return }
  PAT.d = data
  const tudo = data.eu.geral || data.eu.projetos.length > 0   // quem só vê o próprio setor não precisa das outras abas
  casca(imtAbasHTML('pat', 'O que ver', [{ id: 'bens', rotulo: 'Bens', icone: 'list' }, ...(data.eu.geral ? [{ id: 'inventarios', rotulo: 'Inventários', icone: 'clipboard' }] : []), ...(tudo ? [{ id: 'projetos', rotulo: 'Projetos', icone: 'layers' }] : []), ...(data.eu.geral ? [{ id: 'listas', rotulo: 'Lugares e categorias', icone: 'map-pin' }] : [])]))
  PAT.tela = imtCriar({
    id: 'patl', ficha: 'pat-ficha', el: document.getElementById('pat-bens'), acoes: document.getElementById('pat-acoes'), chave: 'siguc_patrimonio_tela', eu: () => PAT.d.eu.id,
    def: patDef(imtDia, data.bens.some(b => b.conferido_em), data.bens.some(b => b.contrato) || (data.entregas || []).length > 0), lista: patLinhas, fichaLarga: true, vaziaInteira: true, agrupar: { vez: 'O que fazer', compra: 'Quem pagou', setor: 'Setor', local: 'Lugar' },
    textos: {
      lista: 'Lista de bens', buscar: 'Buscar bem, número, série ou pessoa…', buscarRotulo: 'Buscar bem', detalhe: 'Bem', todos: 'Todos', semFiltro: 'Nenhum bem com esses filtros.', escolha: 'Escolha um bem na lista.', detalheVazio: '', naoAchou: 'Bem não encontrado ou fora do seu acesso.',
      antigas: (n, aberto) => { const l = [PAT.d.bens.some(b => b.situacao === 'baixado') && 'com baixa', PAT.d.bens.some(b => b.situacao === 'anulado') && 'com cadastro anulado', (PAT.d.avulsos || []).some(a => a.fora) && 'fora do patrimônio'].filter(Boolean), q = l.length > 1 ? `${l.slice(0, -1).join(', ')} ou ${l[l.length - 1]}` : l[0]; return aberto ? `Esconder o que está ${q}` : `Mostrar ${n} ${q}` },
      vazia: () => patGere() ? 'Nenhum bem cadastrado. Comece pela nota fiscal de uma compra.' : PAT.d.eu.tem_setor ? 'Nenhum bem no seu setor ainda. Os que estão com você ficam em <a href="meus-bens.html">Meus bens</a>.' : 'Você ainda não tem setor cadastrado, por isso não há bens para mostrar. Os que estão com você ficam em <a href="meus-bens.html">Meus bens</a>.',
    },
    topoAcoes: estreita => estreita ? `<button type="button" class="imt-cab-b" data-pat="baixar" aria-label="Baixar">${bico('download')}</button>${patGere() ? `<button type="button" class="imt-cab-b" data-pat="novo" aria-label="Cadastrar bens">${bico('plus')}</button>` : ''}`
      : `<button type="button" class="btn btn-secondary" data-pat="baixar">${bico('download')} Baixar</button>${patGere() ? `<button type="button" class="btn btn-primary" data-pat="novo">${bico('plus')} Cadastrar bens</button>` : ''}`,
    linha: patLinha, buscar: patBuscar, cabeca: d => d.codigo || (patDaEntrega(d) ? `Contrato ${d.numero}` : patAvulso(d) ? `Cadastro ${PAT_MODULO[d.modulo].de}` : 'Comprado e sem ficha'), topo: patTopo, corpo: patCorpo, acao: patAcao, clique: patClique,
    passo: d => { const p = patPasso(d, patGere()); return p && { ...p, html: p.outra ? `<button type="button" class="btn btn-secondary pat-outra" data-imt-acao="${p.outra[0]}">${esc(p.outra[1])}</button>` : '' } },
    aoDesenhar: patAoDesenhar, aoAbrir: id => imtEndereco({ item: id }), aoFechar: () => imtEndereco({ item: '' }),
  })
  PAT.abas = imtAbas(document.querySelector('.fade-in'), (id, perguntar) => {
    if (perguntar) return PAT.tela.podeDescartar()
    PAT.tela.mostrar(id === 'bens')
    patInventarios(); patProjetos(); patListas()
  })
  for (const aba of ['inventarios', 'projetos', 'listas']) { const e = document.getElementById('pat-' + aba); if (e) e.addEventListener('click', patClique) }
  const { ver, item, bem, projeto, cadastrar, achado, inv, contrato, entrega } = imtLerEndereco()
  imtEndereco({ bem: '', projeto: '', cadastrar: '', achado: '', inv: '', contrato: '', entrega: '' })
  // o QR da etiqueta traz o número; o endereço das outras telas, o id
  const alvo = item || (bem ? (PAT.d.bens.find(b => b.codigo === patCodigo(bem)) || { id: 'fora' }).id : '')
  if (projeto && PAT.d.projetos.some(p => p.codigo === projeto)) PAT.tela.filtro.projeto = projeto
  if (contrato && patLinhas().some(d => d.contrato && d.contrato.id === contrato)) PAT.tela.filtro.contrato = contrato
  await PAT.abas.ir(alvo || contrato || entrega ? 'bens' : ver)
  patFrase()
  if (alvo && PAT.d.bens.some(b => b.id === alvo && !patVivo(b))) PAT.tela.filtro.todas = true
  PAT.tela.desenhar(alvo)
  if (cadastrar && patGere()) patEntrada(PAT.d.plano.find(p => `${p.projeto}:${p.item}` === cadastrar))
  if (entrega && patGere()) { const d = patLinhas().find(x => x.id === `entrega:${entrega}`); if (d) patEntrada(null, null, null, d); else toast('Os bens desta entrega já têm ficha.', 'info') }
  if (achado && inv && patGere()) patDoInventario(inv, achado)
}

// Bem que a comissão achou sem ficha: o cadastro já abre com o que ela anotou, e o inventário fica sabendo
async function patDoInventario(inv, id) {
  const { data } = await patRpc('pat_inventario', { p_inv: inv }), a = data && data.achados_sem_ficha.find(x => x.id === id)
  if (!a || a.codigo || a.fora) { toast('Este achado já foi resolvido.', 'info'); return }
  patEntrada(null, null, { ...a, inventario: data.codigo })
}
function patFrase() {
  const hoje = imtDia(), n = v => PAT.d.bens.filter(d => patVez(d, hoje) === v).length, falta = PAT.d.plano.reduce((s, p) => s + (p.quantidade == null ? 0 : patFalta(p)), 0), sem = n('sem')
  const soltos = (PAT.d.avulsos || []).filter(a => !a.fora).length
  const l = [n('baixa') && `${patQtd(n('baixa'), 'baixa', 'baixas')} para a chefia decidir`, n('ocorrencia') && `${patQtd(n('ocorrencia'), 'ocorrência aberta', 'ocorrências abertas')}`, (PAT.d.entregas || []).length && `${patQtd(PAT.d.entregas.length, 'entrega de contrato', 'entregas de contrato')} sem ficha`, falta && `${patQtd(falta, 'unidade comprada', 'unidades compradas')} e sem ficha`, soltos && `${patQtd(soltos, 'cadastro', 'cadastros')} de outros módulos sem ficha`, sem && `${patQtd(sem, 'bem', 'bens')} sem responsável`, n('atrasado') && `${patQtd(n('atrasado'), 'empréstimo atrasado', 'empréstimos atrasados')}`].filter(Boolean)
  document.getElementById('pat-frase').textContent = !patGere() ? (PAT.d.eu.geral ? 'Todos os bens da Secretaria, para consulta.' : PAT.d.eu.projetos.length ? 'Os bens do seu setor e dos projetos que você acompanha.' : 'Os bens do seu setor.') : l.length ? l.join(', ') + '.' : 'Nada pendente agora.'
  imtContar('pat-n-bens', PAT.d.bens.filter(patVivo).length, 'Bens cadastrados')
  imtContar('pat-n-inventarios', (PAT.d.inventarios || []).filter(i => ['aberto', 'assinatura'].includes(i.situacao)).length, 'Inventários em andamento')
}
// Depois de gravar: relê tudo e o mesmo bem, sem voltar ao topo
async function patReler(id) {
  const { data, error } = await patRpc('pat_dados')
  if (error) { toast('Salvo, mas a lista não atualizou. Recarregue a página.', 'warning'); return }
  PAT.d = data
  patFrase()
  if (id && data.bens.some(b => b.id === id && !patVivo(b))) PAT.tela.filtro.todas = true
  PAT.tela.pintar(); patInventarios(); patProjetos(); patListas()
  if (id && patLinhas().some(x => x.id === id)) await PAT.tela.abrir(id, { manter: true })
}

// ── Lista ───────────────────────────────────────────────────────────
function patLinha(d) {
  const s = patSit(d, imtDia())
  if (patDaEntrega(d)) return { nome: d.nome, titulo: d.nome, meta: esc(`Contrato ${d.numero} · chegou em ${patDia(d.data)}`), sit: s.rotulo, nivel: s.nivel, extra: '' }
  if (patDoPlano(d)) return { nome: d.nome, titulo: d.nome, meta: esc(patProjeto(d.compra)), sit: s.rotulo, nivel: s.nivel, extra: d.com_ficha ? `${d.com_ficha} com ficha` : '' }
  if (patAvulso(d)) return { nome: d.nome, titulo: d.nome, meta: esc([PAT_MODULO[d.modulo].nome, d.detalhe].filter(Boolean).join(' · ')), sit: s.rotulo, nivel: s.nivel, extra: '' }
  return { nome: d.descricao, titulo: patNome(d), meta: `<span class="imt-prot">${esc(d.codigo)}</span>${d.compra ? ' · ' + esc(patProjeto(d.compra)) : ''}`, sit: s.rotulo, nivel: s.nivel, extra: esc(d.conserto ? d.conserto.oficina : patFora(d) ? d.uso.com : d.responsavel ? d.responsavel.nome : d.termo ? d.termo.pessoa : d.local || '') }
}
async function patBuscar(id) {
  const solto = /^(plano|modulo|entrega):/.test(id), p = solto && patLinhas().find(x => x.id === id)
  return p ? { data: p } : solto || id === 'fora' ? { data: null } : patRpc('pat_bem', { p_bem: id })
}

// ── Ficha ───────────────────────────────────────────────────────────
function patTopo(d) {
  const s = patSit(d, imtDia()), plano = patDoPlano(d), solto = patAvulso(d) || patDaEntrega(d)
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(plano || solto ? d.nome : patNome(d))}</h4><p class="imt-meta">${esc(plano ? patProjeto(d.compra) : patDaEntrega(d) ? `${d.empresa}, contrato ${d.numero}` : solto ? d.detalhe : [d.categoria_nome, d.serie ? 'série ' + d.serie : '', d.tombamento ? 'tombamento ' + d.tombamento : ''].filter(Boolean).join(' · '))}</p>
    <p class="imt-det-sit"><span class="imt-${s.nivel}">${esc(s.rotulo)}</span></p></header>`
}
const patBotoes = l => { const h = l.filter(Boolean).map(([acao, rotulo, icone]) => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${acao}">${icone ? bico(icone) + ' ' : ''}${esc(rotulo)}</button>`).join(''); return h ? `<div class="imt-docs">${h}</div>` : '' }

// Entrega de um contrato: o que chegou, quanto já tem ficha e de onde vem o que a entrada preenche sozinha
function patCorpoEntrega(d) {
  const projs = d.quem_paga.map(k => k === 'sema' ? 'Recurso da Secretaria' : (PAT.d.projetos.find(p => p.codigo === k) || { nome: k }).nome)
  return `<div class="imt-resto">${imtSec('O que chegou', `<ul class="cad-itens">${d.itens.map(i => `<li><span><b>${esc(i.descricao)}</b><span class="imt-meta">${i.com_ficha} de ${i.chegaram} com ficha${i.preco == null ? '' : ` · ${patBRL(i.preco)} cada`}</span></span></li>`).join('')}</ul>`)}
    ${patGere() ? imtSec('Não vira ficha?', `<p class="imt-nota imt-nota-1">Se é material de consumo, se voltou para a empresa ou se o bem já estava cadastrado, tire esta entrega da lista.</p>${patBotoes([['entrega-fora', 'Tirar da lista']])}`) : ''}</div>
  <div class="imt-lado">${imtSec('O contrato', imtDl([['Número', esc(d.numero)], ['Empresa', esc(d.empresa)], ['Chegou em', patDia(d.data)], ['Nota fiscal', esc(d.nota || '')], ['Onde foi entregue', esc(d.local || '')], ['Quem paga', esc(projs.join(', ') || 'Não informado')], ['Empenho', esc(d.empenhos.map(k => k.empenho).join(', '))]]) + `<div class="imt-docs"><a class="btn btn-sm btn-secondary" href="contratos.html?item=${encodeURIComponent(d.contrato.id)}">Abrir o contrato</a></div>`)}</div>`
}
function patCorpoPlano(d) {
  const p = PAT.d.plano.find(x => patIdPlano(x) === d.id), dica = patDica(p, PAT.d.plano), bens = PAT.d.bens.filter(b => b.compra && b.compra.projeto === d.projeto && b.compra.item === d.item && b.situacao !== 'anulado')
const compra = imtSec('A compra', imtDl([['Projeto', esc(d.projeto_nome)], [d.quantidade == null ? 'Demanda' : 'Item do plano', esc(`${d.item} ${d.nome}`)], ['Previsto', d.quantidade == null ? '' : `${patQtd(d.quantidade, 'unidade', 'unidades')}, ${patBRL(d.previsto)}`],
    [d.quantidade == null ? 'Compras de equipamento' : 'Pago', patBRL(d.pago)], ['Com ficha', d.quantidade == null ? String(d.com_ficha) : `${d.com_ficha} de ${d.quantidade}`]]))
  return `<div class="imt-resto">${dica ? `<p class="mesa-nota pat-dica">${esc(dica)}</p>` : ''}
    ${bens.length ? imtSec('Já cadastrados', `<ul class="cad-itens">${bens.map(b => `<li><span><button type="button" class="pat-lk" data-imt-abrir="${esc(b.id)}">${esc(patNome(b))}</button><span class="imt-meta">${esc(b.codigo)}</span></span></li>`).join('')}</ul>`) : ''}
    ${patGere() ? imtSec('Não há mais nada para cadastrar?', `<p class="imt-nota imt-nota-1">Se veio menos do que o previsto, ou se era material de consumo, tire esta compra da lista.</p>${patBotoes([['fechar-item', 'Tirar da lista']])}`) : ''}</div>
  <div class="imt-lado">${compra}</div>`
}

// Cadastro de outro módulo sem ficha: o que ele diz e o que fazer com ele
function patCorpoAvulso(d) {
  const m = PAT_MODULO[d.modulo], abre = (PAT.d.eu.modulos || {})[d.modulo] !== 'sem_acesso'
  return imtSec('O que está no cadastro', imtDl([['Módulo', m.nome], ['Cadastro', esc(d.detalhe || '')], ['Situação lá', esc(d.sit)], ['Quantidade', d.quantidade > 1 ? patQtd(d.quantidade, 'unidade', 'unidades') : ''], ['Marca', esc(d.marca || '')], ['Modelo', esc(d.modelo || '')], ['Série', esc(d.serie || '')], ['Comprado em', patDia(d.comprado)]])
      + (abre ? `<div class="imt-docs"><a class="btn btn-sm btn-secondary" href="${esc(m.abrir(d.registro))}">Abrir ${m.em}</a></div>` : ''))
    + (d.fora ? '' : (d.quantidade === 1 ? imtSec('Já tem ficha aqui?', `<p class="imt-nota imt-nota-1">Se o bem já foi cadastrado no Patrimônio, só ligue os dois.</p>${patBotoes([['ligar-avulso', 'Ligar a um bem cadastrado', 'link']])}`) : '')
      + imtSec('Não é patrimônio?', `<p class="imt-nota imt-nota-1">Material de consumo ou equipamento de outro órgão sai desta lista. O cadastro ${m.de} continua como está.</p>${patBotoes([['fora', 'Tirar da lista']])}`))
}
// Onde o bem é usado, com quem está agora e o que aconteceu com ele lá. O módulo continua cuidando do dia a dia.
function patUsoHTML(d) {
  const u = d.uso, gere = d.pode.editar, m = u && PAT_MODULO[u.modulo], nivel = u && (PAT.d.eu.modulos || {})[u.modulo], link = (url, r) => `<a class="btn btn-sm btn-secondary" href="${esc(url)}">${esc(r)}</a>`
  if (!u) return gere ? imtSec('No dia a dia', `<p class="imt-nota imt-nota-1">Se é usado pela Frota, pelo Biomonitor, por uma brigada ou nas coletas de água, separe aqui: quem cuida de lá completa o cadastro.</p>${patBotoes([['levar', 'Separar para um módulo']])}`) : ''
  if (!u.registro) return imtSec('No dia a dia', `<p class="imt-nota imt-nota-1">Separado ${m.para}. Falta completar o cadastro lá.</p><div class="imt-docs">${nivel === 'editar' ? link(m.completar(d.id), `Completar ${m.em}`) : ''}${gere ? '<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="levar">Mudar</button>' : ''}</div>`)
  return imtSec('No dia a dia', imtDl([['Usado', m.em], ['Cadastro lá', esc([u.nome, u.detalhe].filter(Boolean).join(', '))], ['Situação lá', `<span class="imt-${u.nivel}">${esc(u.sit)}</span>`], ['Agora com', esc(patHoje(u))]])
    + ((d.movimentos || []).length ? `<ul class="cad-itens">${d.movimentos.map(x => `<li><span>${esc(x.texto)}${x.em ? `<span class="imt-meta">${imtDataHora(x.em)}</span>` : ''}</span></li>`).join('')}</ul>` : '')
    + `<div class="imt-docs">${nivel && nivel !== 'sem_acesso' ? link(m.abrir(u.registro), `Abrir ${m.em}`) : ''}${gere ? `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="desligar-modulo">Desligar ${m.de}</button>` : ''}</div>`)
}

function patCorpo(d) {
  if (patDaEntrega(d)) return patCorpoEntrega(d)
  if (patDoPlano(d)) return patCorpoPlano(d)
  if (patAvulso(d)) return patCorpoAvulso(d)
  const p = d.pode, n = d.entrada, c = d.contas, fotos = Object.keys(PAT_FOTO).map(k => patFotoHTML(d, k)).join(''), usos = d.usos.map(v => `<li><span><b>${esc(patProjeto(v))}</b><span class="imt-meta">desde ${patDia(v.desde)}</span></span>${p.editar ? `<span class="cad-dir"><button type="button" class="btn btn-sm btn-ghost" data-pat="desligar" data-v="${esc(v.id)}">Desligar</button></span>` : ''}</li>`).join('')
  const termos = d.termos.map(t => `<li><span><b>${esc(t.codigo)}</b><span class="imt-meta">${esc(t.pessoa)}, ${PAT_TERMO[t.situacao]}</span></span><span class="cad-dir"><button type="button" class="btn btn-sm btn-secondary" data-pat="pdf" data-tipo="termo" data-v="${esc(t.id)}">Termo</button>${t.devolucao ? `<button type="button" class="btn btn-sm btn-secondary" data-pat="pdf" data-tipo="devolucao" data-v="${esc(t.devolucao)}">Devolução ${esc(t.devolucao_codigo)}</button>` : ''}</span></li>`).join('')
  const emCurso = !!(d.ocorrencia || d.conserto || d.baixa)   // o que está acontecendo vem antes de quem pagou
  return `<div class="imt-resto">${emCurso ? pabSecoes(d) : ''}
    ${imtSec('Quem pagou', imtDl(d.compra ? [['Projeto', esc(d.compra.nome)], ['Item', d.compra.item ? esc(`${d.compra.item} ${d.item_nome || '(não está mais na planilha)'}`) : ''], ['De quem é', d.titularidade ? PAT_DONO[d.titularidade] : '']] : [['Origem', PAT_ORIGEM[d.origem]], ['Documento', esc(n.origem_detalhe || '')]]) + (d.compra && p.corrigir ? patBotoes([['corrigir-projeto', 'Corrigir quem pagou']]) : ''))}
    ${imtSec('Serve também a', (usos ? `<ul class="cad-itens">${usos}</ul>` : `<p class="imt-nota imt-nota-1">Nenhum outro projeto.</p>`) + (p.editar ? patBotoes([['ligar', 'Ligar a um projeto', 'link']]) : ''))}
    ${imtSec('Com quem está', imtDl([['Responsável', d.responsavel ? esc(d.responsavel.nome) : 'Ninguém'], ['Setor', esc(d.setor || '')], [patVivo(d) ? 'Lugar' : 'Último lugar', esc(d.local || '')], ['Unidade', esc(d.uc || '')], ['Devolver até', patDia(d.devolver_ate)], ['Último inventário', d.conferido_em ? `conferido em ${patDia(d.conferido_em)}` : '']]) + patBotoes([p.receber && ['receber', 'Receber de volta']]))}
    ${patUsoHTML(d)}
    ${emCurso ? '' : pabSecoes(d)}
    ${termos ? imtSec('Termos e devoluções', `<ul class="cad-itens">${termos}</ul>`) : ''}
    ${d.historico.length ? `<details class="imt-sec pat-historico"><summary>${bico('chevron-right')}Histórico (${d.historico.length})</summary><ol class="imt-evs">${d.historico.map(e => `<li class="imt-ev"><div class="imt-ev-quando">${imtDataHora(e.criado_em)}</div><div class="imt-ev-txt"><b>${esc(e.autor)}</b> ${esc(e.texto)}${e.motivo ? `<br><span class="imt-meta">${esc(e.motivo)}</span>` : ''}</div></li>`).join('')}</ol></details>` : ''}</div>
  <div class="imt-lado"><section class="imt-sec"><h4>Fotos</h4><div class="imt-fotos pat-fotos">${fotos}</div></section>
    ${imtSec('O bem', imtDl([['Número', esc(d.codigo)], ['Tombamento', esc(d.tombamento || (p.editar ? 'Ainda sem o do Estado' : ''))], ['Série', esc(d.serie || (d.pede_serie ? 'Falta informar' : ''))], ['Estado', PAT_CONDICAO[d.condicao]], ['Detalhes', esc(d.especificacao || '')], ['Garantia até', patDia(d.garantia_ate)], ['Dados gravados', pabDados(d)], ['Observação', esc(d.observacao || '')]]) + patBotoes([p.editar && ['editar', 'Editar', 'edit'], patVivo(d) && ['etiqueta', 'Etiqueta', 'qr']]))}
    ${c ? imtSec('A compra', imtDl([['Valor', patBRL(d.valor)], ['Hoje vale', `${patBRL(c.hoje)}${d.uso_desde || !patVivo(d) ? '' : ' (ainda sem uso)'}`], ['Chegou em', patDia(d.adquirido_em)], ['Em uso desde', patDia(d.uso_desde)], ['Vida útil', `${c.vida_util_meses % 12 ? `${c.vida_util_meses} meses` : patQtd(c.vida_util_meses / 12, 'ano', 'anos')}${c.conferida ? '' : ' (a conferir com a contabilidade)'}`],
      ['Contrato', d.contrato ? `<a class="pat-lk" href="contratos.html?item=${encodeURIComponent(d.contrato.id)}">${esc(d.contrato.numero)}</a>` : ''], ['Fornecedor', esc(n.fornecedor || '')], ['Empenho', esc(n.empenho || '')], ['Nota fiscal', n.nf_numero ? `${esc(n.nf_numero)}${n.nf_data ? ` de ${patDia(n.nf_data)}` : ''}` : d.nota_pendente ? '<span class="imt-alerta">Falta anexar</span>' : ''], ['Mesma nota', n.junto ? `${n.faixa}` : '']])
      + `<div class="imt-docs">${n.nf_caminho ? `<button type="button" class="btn btn-sm btn-secondary" data-pat="abrir" data-v="${esc(n.nf_caminho)}">${bico('file-text')} Abrir a nota</button>` : d.nota_pendente && p.editar ? '<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="nota">Anexar a nota</button>' : ''}${p.corrigir ? '<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="corrigir">Corrigir valor ou datas</button>' : ''}</div>`) : ''}
    ${imtSec('Mais opções', patBotoes([['link', 'Copiar o link', 'link'], ...pabMais(d), p.anular && ['anular', 'Anular o cadastro', 'trash']]))}</div>`
}
function patFotoHTML(d, k) {
  const url = patUrl(d.fotos[k]), nome = `${PAT_FOTO[k]}, ${d.codigo}`
  if (!url && !d.pode.foto) return ''
  return `<figure>${url ? `<a ${fotoAttr(url)} target="_blank" rel="noopener" aria-label="Ver em tamanho grande: ${esc(nome)}"><img ${fotoAttr(url)} alt="${esc(nome)}"></a>` : '<div class="pat-sem-foto">Sem foto</div>'}<figcaption>${PAT_FOTO[k]}</figcaption>
    ${d.pode.foto ? `<label class="btn btn-sm btn-ghost">${url ? 'Trocar' : 'Pôr foto'}<input type="file" class="imt-so-leitor" accept="image/*" data-pat-foto="${k}" aria-label="${url ? 'Trocar' : 'Pôr'} a foto: ${PAT_FOTO[k]}"></label>` : ''}</figure>`
}
function patAoDesenhar(f) {
  imtAssinar(f)
  f.querySelectorAll('[data-pat-foto]').forEach(c => c.addEventListener('change', () => patTrocarFoto(PAT.tela.det, c.dataset.patFoto, c)))
}

// ── Arquivos ──
async function patTrocarFoto(d, tipo, campo) {
  if (!campo.files[0]) return
  const ok = await imtGravar(campo.closest('label'), async () => patRpc('pat_bem_foto', { p_bem: d.id, p_tipo: tipo, p_caminho: await patSubir(d.id, campo.files[0], true) }), 'Foto salva.')
  if (ok) patReler(d.id)
}
// ── Ações ───────────────────────────────────────────────────────────
// Projeto e item numa escolha só. O que gera bem vem primeiro.
async function patItens() {
  if (!PAT.itens) { const { data, error } = await patRpc('pat_itens'); if (error) throw error; PAT.itens = data }
  return PAT.itens
}
const patOpcoesItens = itens => PAT.d.projetos.filter(p => p.ativo).flatMap(p => p.itens ? [...(itens[p.codigo] || [])].sort((a, b) => b.gera_bem - a.gera_bem).map(i => [`${p.codigo}|${i.item}`, `${p.nome}, ${i.item} ${i.nome}`]) : [[`${p.codigo}|`, p.nome]])
const patSeparar = v => { const [projeto, item] = String(v || '').split('|'); return { p_projeto: projeto, p_item: item || null } }
// Lista de apoio que falta: avisa e não abre o formulário pela metade
async function patCarregar(b, fn) {
  const volta = b ? btnEspera(b) : () => {}
  try { return await fn() } catch (e) { toast('Não carregou: ' + (e.message || e), 'error'); return null } finally { volta() }
}
const patAssinar = motivo => reautenticar({ motivo, justificativa: false, sempre: true })

const PAT_ACAO = {
  'entrega-fora': d => cadAbrir({ T: PAT.tela, titulo: 'Tirar da lista', dentro: true, pref: 'pk', rotulo: 'Tirar da lista', certo: 'Entrega fora da lista. A ficha do contrato guarda o motivo.', campos: [{ k: 'motivo', r: 'Por quê', t: 'area', linhas: 2, obr: true, ph: 'Material de consumo' }], fim: () => patReler(), gravar: v => patRpc('pat_entrega_fora', { p_entrega: d.entrega, p_motivo: v.motivo }) }),
  cadastrar: d => patDaEntrega(d) ? patEntrada(null, null, null, d) : patAvulso(d) ? patEntrada(null, d) : patEntrada(PAT.d.plano.find(p => patIdPlano(p) === d.id)),
  'voltar-avulso': (d, b) => imtGravar(b, () => patRpc('pat_modulo_fora', { p_modulo: d.modulo, p_registro: d.registro, p_motivo: null }), 'De volta à lista.').then(ok => { if (ok) patReler(d.id) }),
  fora: d => cadAbrir({ T: PAT.tela, titulo: 'Não é patrimônio', dentro: true, pref: 'pz', rotulo: 'Tirar da lista', certo: 'Fora da lista do Patrimônio.', campos: [{ k: 'motivo', r: 'Por quê', t: 'area', linhas: 2, obr: true, ph: 'Material de consumo' }], fim: () => patReler(), gravar: v => patRpc('pat_modulo_fora', { p_modulo: d.modulo, p_registro: d.registro, p_motivo: v.motivo }) }),
  'ligar-avulso'(d) {
    const livres = PAT.d.bens.filter(b => patVivo(b) && !(b.uso && b.uso.registro))
    if (!livres.length) { toast('Todos os bens cadastrados já têm uso num módulo. Use Cadastrar no Patrimônio.', 'info'); return }
    cadAbrir({ T: PAT.tela, titulo: 'Ligar a um bem cadastrado', dentro: true, pref: 'pu', rotulo: 'Ligar', certo: 'Ligado. Marca, modelo e série passam a vir daqui.', campos: [{ k: 'bem', r: 'Qual bem é este', t: 'escolha', obr: true, largo: true, vazio: 'Escolha…', ops: livres.map(b => [b.id, `${b.codigo}, ${patNome(b)}${b.serie ? `, série ${b.serie}` : ''}`]) }],
      fim: patReler, gravar: async v => ({ ...await patRpc('pat_modulo_ligar', { p_modulo: d.modulo, p_registro: d.registro, p_bens: [v.bem] }), id: v.bem }) })
  },
  // Separar é do gestor; completar (placa, grupo, brigada, nome da sonda) é de quem cuida do módulo
  levar(d) {
    const iguais = PAT.d.bens.filter(b => b.id !== d.id && patVivo(b) && patNome(b) === patNome(d) && !(b.uso && (b.uso.registro || b.uso.modulo === (d.uso || {}).modulo))), ops = Object.entries(PAT_MODULO).filter(([k]) => k !== 'frota' || d.categoria === 'veiculos').map(([k, m]) => [k, m.nome])
    cadAbrir({ T: PAT.tela, titulo: 'Separar para um módulo', dentro: true, pref: 'pv', rotulo: 'Separar', certo: 'Pronto. Falta completar o cadastro na tela do módulo.', campos: [
      { k: 'modulo', r: 'Onde vai ser usado', t: 'escolha', obr: true, largo: true, novo: (d.uso || {}).modulo || '', ops: [...ops, ...(d.uso ? [['nenhum', 'Em nenhum módulo']] : [])] }, ...(iguais.length ? [{ k: 'junto', r: 'Separar junto', t: 'marcas', ops: iguais.map(b => [b.id, `${patNome(b)}, ${b.codigo}`]) }] : [])],
      fim: () => patReler(d.id), gravar: v => patRpc('pat_bem_destinar', { p_bens: [d.id, ...(v.junto || [])], p_modulo: v.modulo === 'nenhum' ? '' : v.modulo }) })
  },
  'desligar-modulo': d => cadAbrir({ T: PAT.tela, titulo: `Desligar ${PAT_MODULO[d.uso.modulo].de}`, dentro: true, pref: 'pw', rotulo: 'Desligar', certo: 'Desligado. O cadastro de lá continua.', antes: '<p>Para quando o bem foi ligado ao cadastro errado. O cadastro do módulo continua lá, sem ficha no Patrimônio.</p>', campos: [{ k: 'motivo', r: 'Por quê', t: 'area', linhas: 2, obr: true }], fim: () => patReler(d.id), gravar: v => patRpc('pat_modulo_desligar', { p_modulo: d.uso.modulo, p_registro: d.uso.registro, p_motivo: v.motivo }) }),
  link: (d, b) => imtCopiar(`${location.origin}${location.pathname}?bem=${d.codigo}`, b),
  termo: (d, b) => patDocumento('termo', d.termo.id, b),
  etiqueta: d => patEtiquetas([d]),
  editar: d => cadAbrir({ T: PAT.tela, titulo: 'Editar', d: { ...d, local: d.local }, pref: 'pe', campos: [
    { k: 'descricao', r: 'O que é', obr: true, largo: true }, { k: 'marca', r: 'Marca' }, { k: 'modelo', r: 'Modelo' }, { k: 'serie', r: 'Número de série' }, { k: 'tombamento', r: 'Tombamento do Estado', dica: 'O número da plaqueta do Estado, quando chegar.' },
    { k: 'condicao', r: 'Estado', t: 'escolha', obr: true, ops: Object.entries(PAT_CONDICAO) }, { ...PAT_LOCAL, r: 'Onde está' }, { k: 'garantia_ate', r: 'Garantia até', t: 'data' }, { k: 'especificacao', r: 'Detalhes', t: 'area', linhas: 2 }, { k: 'observacao', r: 'Observação', t: 'area', linhas: 2 }],
    certo: 'Bem atualizado.', fim: patReler, gravar: async v => { const { local, ...r } = v; if (local) r.local_id = await patLocalId(local); return patRpc('pat_bem_editar', { p_bem: d.id, p: r, p_motivo: null, p_versao: d.versao }) } }),
  corrigir: d => cadAbrir({ T: PAT.tela, titulo: 'Corrigir valor ou datas', d: { ...d, vida_util_meses: d.contas.vida_util_meses, residual_pct: d.contas.residual_pct }, pref: 'pc', campos: [
    { k: 'valor', r: 'Valor (R$)', t: 'numero', passo: '0.01', min: 0, obr: true }, { k: 'categoria', r: 'Categoria', t: 'escolha', obr: true, ops: PAT.d.categorias.map(c => [c.codigo, c.nome]) }, { k: 'adquirido_em', r: 'Chegou em', t: 'data', obr: true }, { k: 'uso_desde', r: 'Em uso desde', t: 'data' },
    { k: 'vida_util_meses', r: 'Vida útil (meses)', t: 'numero', passo: 1, min: 1, obr: true }, { k: 'residual_pct', r: 'Residual (%)', t: 'numero', passo: '0.01', min: 0, obr: true }, { k: 'motivo', r: 'Por que está corrigindo', t: 'area', linhas: 2, obr: true }],
    certo: 'Correção salva.', fim: patReler, gravar: v => { const { motivo, ...r } = v; return patRpc('pat_bem_editar', { p_bem: d.id, p: r, p_motivo: motivo, p_versao: d.versao }) } }),
  async entregar(d, b) {
    const pessoas = PAT.pessoas || await patCarregar(b, async () => { const r = await patRpc('pat_pessoas'); if (r.error) throw r.error; return r.data })
    if (!pessoas) return
    PAT.pessoas = pessoas
    // os livres da mesma compra vêm primeiro: costumam ir juntos
    const livres = PAT.d.bens.filter(x => x.id !== d.id && ['sem_destino', 'guardado'].includes(x.situacao) && patSolto(x)).sort((x, y) => (patNome(y) === patNome(d)) - (patNome(x) === patNome(d))).slice(0, 40)
    cadAbrir({ T: PAT.tela, titulo: 'Entregar a alguém', dentro: true, pref: 'pt', rotulo: 'Mandar o termo', certo: 'Termo enviado. O bem muda de mãos quando a pessoa aceitar com a senha.', antes: '<p>A pessoa recebe um aviso no sino e aceita com a senha dela. Não precisa imprimir.</p>', campos: [
      { k: 'pessoa', r: 'Quem vai receber', t: 'escolha', obr: true, largo: true, vazio: 'Escolha a pessoa…', novo: d.separado && pessoas.some(x => x.id === d.separado.pessoa_id) ? d.separado.pessoa_id : '', ops: pessoas.map(x => [x.id, x.nome + (x.setor ? ` (${x.setor})` : ' (sem setor cadastrado)')]), dica: 'Para uma equipe de campo, escolha o responsável por ela.' },
      { k: 'tipo', r: 'Para', t: 'escolha', obr: true, novo: 'uso', ops: [['uso', 'Uso no trabalho, sem prazo'], ['emprestimo', 'Empréstimo, com data para devolver']] }, { k: 'devolver_ate', r: 'Devolver até', t: 'data', obr: true, se: ['tipo', v => v === 'emprestimo'] },
      { ...PAT_LOCAL, obr: false, dica: 'Em branco, continua onde está.' }, { k: 'observacao', r: 'Observação', largo: true }, ...(livres.length ? [{ k: 'junto', r: 'Entregar junto', t: 'marcas', ops: livres.map(x => [x.id, `${patNome(x)}, ${x.codigo}`]) }] : [])],
      fim: () => patReler(d.id), gravar: async v => patRpc('pat_termo_criar', { p: { bens: [d.id, ...(v.junto || [])], pessoa: v.pessoa, tipo: v.tipo, devolver_ate: v.devolver_ate, local_id: v.local ? await patLocalId(v.local) : null, observacao: v.observacao } }) })
  },
  receber(d) {
    const outros = PAT.d.bens.filter(x => x.id !== d.id && x.responsavel && x.responsavel.id === d.responsavel.id && patSolto(x))
    cadAbrir({ T: PAT.tela, titulo: `Receber de volta de ${d.responsavel.nome}`, dentro: true, pref: 'pr', rotulo: 'Receber e assinar', certo: 'Devolução registrada. A pessoa recebeu o comprovante.', antes: '<p>Confira o bem na mão. A sua senha vale como assinatura de quem recebeu.</p>', campos: [
      { k: 'condicao', r: 'Como voltou', t: 'escolha', obr: true, ops: Object.entries(PAT_CONDICAO) }, PAT_LOCAL, { k: 'observacao', r: 'Observação', largo: true, ph: 'Veio com carregador e capa' },
      ...(outros.length ? [{ k: 'junto', r: 'Voltaram junto, no mesmo estado', t: 'marcas', ops: outros.map(x => [x.id, `${patNome(x)}, ${x.codigo}`]) }] : [])],
      fim: () => patReler(d.id), gravar: async v => {
        const local_id = await patLocalId(v.local)
        if (!await patAssinar('assinar que recebeu de volta')) return { desistiu: true }
        return patRpc('pat_devolver', { p: { bens: [d.id, ...(v.junto || [])].map(id => ({ id, condicao: v.condicao })), local_id, observacao: v.observacao } })
      } })
  },
  guardar: d => cadAbrir({ T: PAT.tela, titulo: 'Deixar guardado', dentro: true, pref: 'pg', rotulo: 'Guardar', certo: 'Bem guardado.', campos: [PAT_LOCAL], fim: () => patReler(d.id), gravar: async v => patRpc('pat_bem_guardar', { p_bem: d.id, p_local: await patLocalId(v.local) }) }),
  responder: d => cadAbrir({ T: PAT.tela, titulo: 'Responder', dentro: true, pref: 'ps', rotulo: 'Responder', certo: 'Resposta enviada.', campos: [{ k: 'texto', r: 'O que ficou combinado', t: 'area', obr: true }], fim: () => patReler(d.id), gravar: v => patRpc('pat_pedido_resolver', { p_bem: d.id, p_texto: v.texto }) }),
  anular: d => cadAbrir({ T: PAT.tela, titulo: 'Anular o cadastro', dentro: true, pref: 'pa', rotulo: 'Anular', perigo: true, certo: 'Cadastro anulado.', antes: `<p>Só para cadastro feito por engano. O número ${esc(d.codigo)} não volta a ser usado.</p>`, campos: [{ k: 'motivo', r: 'O que está errado', t: 'area', linhas: 2, obr: true }], fim: () => patReler(d.id), gravar: v => patRpc('pat_bem_anular', { p_bem: d.id, p_motivo: v.motivo }) }),
  'fechar-item': d => cadAbrir({ T: PAT.tela, titulo: 'Tirar da lista', dentro: true, pref: 'pf', rotulo: 'Tirar da lista', certo: 'Compra fora da lista. Ela continua na aba Projetos.', campos: [{ k: 'motivo', r: 'Por quê', t: 'area', linhas: 2, obr: true, ph: 'Vieram 5 unidades, e não 6' }], fim: () => patReler(), gravar: v => patRpc('pat_item_fechar', { p_projeto: d.projeto, p_item: d.item, p_motivo: v.motivo }) }),
  async ligar(d, b) {
    const itens = await patCarregar(b, patItens)
    if (itens) cadAbrir({ T: PAT.tela, titulo: 'Ligar a um projeto', dentro: true, pref: 'pl', rotulo: 'Ligar', certo: 'Bem ligado ao projeto.', antes: '<p>Para bem usado num projeto que não pagou por ele.</p>', campos: [
      { k: 'alvo', r: 'Projeto', t: 'escolha', obr: true, largo: true, vazio: 'Escolha…', ops: patOpcoesItens(itens).filter(([v]) => ![d.compra, ...d.usos].some(x => x && x.projeto === v.split('|')[0])) }, { k: 'desde', r: 'Desde', t: 'data', obr: true, novo: imtDia }],
      fim: () => patReler(d.id), gravar: v => patRpc('pat_projeto_ligar', { p_bem: d.id, ...patSeparar(v.alvo), p_desde: v.desde }) })
  },
  async 'corrigir-projeto'(d, b) {
    const itens = await patCarregar(b, patItens)
    if (itens) cadAbrir({ T: PAT.tela, titulo: 'Corrigir quem pagou', dentro: true, pref: 'px', rotulo: 'Corrigir', certo: 'Correção salva.', antes: `<p>Hoje: ${esc(patProjeto(d.compra))}.</p>`, campos: [{ k: 'alvo', r: 'Projeto certo', t: 'escolha', obr: true, largo: true, vazio: 'Escolha…', ops: patOpcoesItens(itens) }, { k: 'motivo', r: 'Por que está corrigindo', t: 'area', linhas: 2, obr: true }],
      fim: () => patReler(d.id), gravar: v => patRpc('pat_projeto_corrigir', { p_bem: d.id, ...patSeparar(v.alvo), p_motivo: v.motivo }) })
  },
  nota(d) {
    let lida = {}
    const j = cadAbrir({ T: PAT.tela, titulo: 'Anexar a nota fiscal', dentro: true, pref: 'pn', rotulo: 'Anexar', certo: 'Nota anexada.', antes: `${d.entrada.junto ? `<p>Vale para ${esc(d.entrada.faixa)}, que entraram juntos.</p>` : ''}<label class="btn btn-secondary pat-arq">${bico('upload')} <span>Escolher PDF ou XML</span><input type="file" class="imt-so-leitor" id="pn-arq" accept=".pdf,.xml,application/pdf,text/xml"></label>`,
      campos: [{ k: 'numero', r: 'Número da nota', obr: true }, { k: 'data', r: 'Data da nota', t: 'data' }, { k: 'fornecedor', r: 'Fornecedor', largo: true, novo: d.entrada.fornecedor || '' }], fim: () => patReler(d.id), gravar: async v => {
        const f = j.el.querySelector('#pn-arq').files[0]
        if (!f) return { error: { message: 'escolha o arquivo da nota.' } }
        return patRpc('pat_entrada_nota', { p_bem: d.id, p: { ...v, chave: lida.chave, nome: f.name, caminho: await patSubir(d.entrada.id, f) } })
      } })
    j.el.querySelector('#pn-arq').addEventListener('change', async ev => {
      const f = ev.target.files[0], campo = k => j.el.querySelector(`[data-cad="${k}"]`)
      if (!f) return
      j.el.querySelector('.pat-arq span').textContent = f.name
      try { lida = await PatNF.lerArquivo(f) } catch (e) { lida = {}; return }   // nota digitalizada: a pessoa preenche
      if (!campo('numero').value) campo('numero').value = lida.numero || ''
      if (!campo('data').value) campo('data').value = lida.emissao || ''
      if (!campo('fornecedor').value) campo('fornecedor').value = lida.emitente || ''
    })
  },
}
function patAcao(a, d, b) { const f = PAT_ACAO[a] || PAB_ACAO[a]; if (f) f(d, b) }

function patClique(ev) {
  const t = ev.target.closest('[data-pat]')
  if (!t) return
  const { pat, v, tipo } = t.dataset
  if (pat === 'novo') patEntrada()
  else if (pat === 'inventario') pinAbrir(t)
  else if (pat === 'baixar') patBaixar()
  else if (pat === 'relacao') patBaixar(v)
  else if (pat === 'abrir') patAbrirArquivo(v, t)
  else if (pat === 'pdf') patDocumento(tipo, v, t)
  else if (pat === 'desligar') patDesligar(v)
  else if (pat === 'ver-projeto') PAT.abas.ir('bens').then(ok => { if (ok !== false) PAT.tela.filtrar({ projeto: v }) })
  else if (pat === 'projeto') patProjetoForm(v)
  else if (pat === 'local') patLocalForm(v)
  else if (pat === 'categoria') patCategoriaForm(v)
  else if (pat === 'reabrir') imtGravar(t, () => patRpc('pat_item_fechar', { p_projeto: v.split('|')[0], p_item: v.split('|')[1], p_motivo: null }), 'A compra voltou para a lista.').then(ok => { if (ok) patReler() })
}
function patDesligar(vinculo) {
  const d = PAT.tela.det, u = d.usos.find(x => x.id === vinculo)
  cadAbrir({ T: PAT.tela, titulo: `Desligar de ${u.nome}`, dentro: true, pref: 'pd', rotulo: 'Desligar', certo: 'Ligação encerrada.', campos: [{ k: 'ate', r: 'Último dia no projeto', t: 'data', obr: true, novo: imtDia }], fim: () => patReler(d.id), gravar: v => patRpc('pat_projeto_desligar', { p_vinculo: vinculo, p_ate: v.ate }) })
}

// ── Projetos ────────────────────────────────────────────────────────
function patProjetos() {
  const el = document.getElementById('pat-projetos')
  if (!el || el.hidden) return
  const vivos = PAT.d.bens.filter(b => b.situacao !== 'anulado'), l = PAT.d.projetos.filter(p => PAT.d.eu.geral || PAT.d.eu.projetos.includes(p.codigo))
  el.innerHTML = `${patGere() ? `<div class="pat-topo"><button type="button" class="btn btn-primary" data-pat="projeto" data-v="">${bico('plus')} Novo projeto</button></div>` : ''}<div class="pat-projs">${l.map(p => {
    const bens = vivos.filter(b => b.compra && b.compra.projeto === p.codigo), usa = vivos.filter(b => b.usos.some(u => u.projeto === p.codigo)), plano = PAT.d.plano.filter(x => x.projeto === p.codigo && x.comprado)
    return `<section class="card pat-proj${p.ativo ? '' : ' fora'}"><h3>${esc(p.nome)}</h3>${imtDl([['Bens comprados', String(bens.length)], ['Valor', bens.length ? patBRL(bens.reduce((s, b) => s + Number(b.valor || 0), 0)) : ''], ['Com baixa', String(bens.filter(b => b.situacao === 'baixado').length || '')], ['Usa também', usa.length ? patQtd(usa.length, 'bem de outra origem', 'bens de outra origem') : ''], ['Financiador', esc(p.financiador || '')], ['Contrato', esc(p.contrato || '')], ['De quem são', PAT_DONO[p.titularidade]], ['Situação', p.ativo ? '' : 'Encerrado']])}
      ${plano.length ? patPlanoHTML(plano, PAT.d.eu.gere) : ''}
      <div class="imt-docs"><button type="button" class="btn btn-sm btn-secondary" data-pat="ver-projeto" data-v="${esc(p.codigo)}">Ver os bens</button><button type="button" class="btn btn-sm btn-secondary" data-pat="relacao" data-v="${esc(p.codigo)}">${bico('download')} Relação de bens</button>${patGere() ? `<button type="button" class="btn btn-sm btn-secondary" data-pat="projeto" data-v="${esc(p.codigo)}">${bico('edit')} Editar</button>` : ''}</div></section>`
  }).join('')}</div>`
}
function patProjetoForm(codigo) {
  const p = PAT.d.projetos.find(x => x.codigo === codigo)
  const j = imtJanela(p ? p.nome : 'Novo projeto', cadForm(PAT_CAMPOS_PROJETO, p, 'pj'), 'Salvar', 620)
  j.ok.addEventListener('click', async () => {
    const v = cadLer(j.el, PAT_CAMPOS_PROJETO, p)
    if (v && await imtGravar(j.ok, () => patRpc('pat_projeto_salvar', { p_codigo: p ? p.codigo : null, p: v }), 'Projeto salvo.')) { j.fechar(); PAT.itens = null; patReler(PAT.tela.detId) }
  })
}
const PAT_CAMPOS_PROJETO = [
  { k: 'nome', r: 'Nome', obr: true, largo: true }, { k: 'financiador', r: 'Financiador' }, { k: 'contrato', r: 'Contrato' },
  { k: 'titularidade', r: 'De quem são os bens', t: 'escolha', obr: true, largo: true, novo: 'a_confirmar', ops: Object.entries(PAT_DONO), dica: 'Está no contrato do projeto. Pode ficar a confirmar.' },
  { k: 'frase_etiqueta', r: 'Frase na etiqueta', largo: true, ph: 'Adquirido com recursos do projeto…', confere: v => v && v.length > 90 ? 'A frase da etiqueta vai até 90 letras.' : '' }, { k: 'ativo', r: 'Projeto em andamento', t: 'sim', novo: true },
]

// ── Lugares e categorias ────────────────────────────────────────────
function patListas() {
  const el = document.getElementById('pat-listas')
  if (!el || el.hidden) return
  const n = id => PAT.d.bens.filter(b => b.local_id === id && patVivo(b)).length, uc = id => PAT.d.ucs.find(u => u.id === id)
  el.innerHTML = `<section class="card pat-lista"><div class="pat-lista-cab"><h3>Lugares</h3>${patGere() ? `<button type="button" class="btn btn-secondary" data-pat="local" data-v="">${bico('plus')} Novo lugar</button>` : ''}</div>${PAT.d.locais.length ? `<div class="table-wrap"><table><thead><tr><th>Lugar</th><th>Unidade de conservação</th><th>Bens</th></tr></thead><tbody>${PAT.d.locais.map(l => `<tr><td>${patGere() ? `<button type="button" class="pat-lk" data-pat="local" data-v="${esc(l.id)}">${esc(l.nome)}</button>` : esc(l.nome)}${l.ativo ? '' : ' (fora de uso)'}</td><td>${esc(l.uc_id ? (uc(l.uc_id) || {}).nome || '' : 'Nenhuma')}</td><td>${n(l.id)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="imt-nota">Nenhum lugar ainda. Eles nascem quando você escreve onde um bem está.</p>'}</section>
    <section class="card pat-lista"><div class="pat-lista-cab"><h3>Categorias e vida útil</h3></div><p class="imt-nota imt-nota-1">A vida útil segue a referência federal até a contabilidade da SEMA confirmar.${PAT.d.eu.chefia ? ' Clique numa categoria para conferir.' : ''}</p><div class="table-wrap"><table><thead><tr><th>Categoria</th><th>Vida útil</th><th>Residual</th><th>Contabilidade</th></tr></thead><tbody>${PAT.d.categorias.map(c => `<tr><td>${PAT.d.eu.chefia ? `<button type="button" class="pat-lk" data-pat="categoria" data-v="${esc(c.codigo)}">${esc(c.nome)}</button>` : esc(c.nome)}</td><td>${c.vida_util_meses % 12 ? `${c.vida_util_meses} meses` : patQtd(c.vida_util_meses / 12, 'ano', 'anos')}</td><td>${Number(c.residual_pct)}%</td><td>${c.conferida ? 'Conferida' : '<span class="imt-alerta">A conferir</span>'}</td></tr>`).join('')}</tbody></table></div></section>`
}
function patLocalForm(id) {
  const l = PAT.d.locais.find(x => x.id === id), campos = [{ k: 'nome', r: 'Nome do lugar', obr: true, largo: true, ph: 'Sala 3, sede' }, { k: 'uc_id', r: 'Unidade de conservação', t: 'escolha', largo: true, vazio: 'Nenhuma', ops: PAT.d.ucs.map(u => [u.id, u.nome]), dica: 'Se o lugar fica dentro de uma unidade.' }, { k: 'ativo', r: 'Em uso', t: 'sim', novo: true, so: 'editar' }]
  const j = imtJanela(l ? 'Mudar o lugar' : 'Novo lugar', cadForm(campos, l, 'pq'), 'Salvar', 520)
  j.ok.addEventListener('click', async () => {
    const v = cadLer(j.el, campos, l)
    if (v && await imtGravar(j.ok, () => patRpc('pat_local_salvar', { p_id: l ? l.id : null, p_nome: v.nome, p_uc: v.uc_id, p_ativo: l ? v.ativo : true }), 'Lugar salvo.')) { j.fechar(); patReler(PAT.tela.detId) }
  })
}
function patCategoriaForm(codigo) {
  const c = PAT.d.categorias.find(x => x.codigo === codigo), campos = [{ k: 'vida_util_meses', r: 'Vida útil (meses)', t: 'numero', passo: 1, min: 1, obr: true }, { k: 'residual_pct', r: 'Residual (%)', t: 'numero', passo: '0.01', min: 0, obr: true, dica: 'Quanto o bem ainda vale no fim da vida útil.' }, { k: 'conferida', r: 'A contabilidade confirmou', t: 'sim' }]
  const j = imtJanela(c.nome, cadForm(campos, c, 'py') + `<p class="imt-nota">${c.conferida ? 'Vale para os bens cadastrados daqui em diante.' : 'Vale também para os bens já cadastrados nesta categoria.'}</p>`, 'Salvar', 520)
  j.ok.addEventListener('click', async () => {
    const v = cadLer(j.el, campos, c)
    if (v && await imtGravar(j.ok, () => patRpc('pat_categoria_salvar', { p_codigo: codigo, p_vida: v.vida_util_meses, p_residual: v.residual_pct, p_conferida: v.conferida }), 'Categoria salva.')) { j.fechar(); patReler(PAT.tela.detId) }
  })
}
