// Chamados de TI — tela da mesa (migrations 466, 469 e 474). Prefixo chm. Lista e ficha na peça comum (js/lista-detalhe.js); rótulos e frases em
// js/chamados.js; abrir em js/chamados-abrir.js; equipamentos em js/chamados-equipamentos.js; conserto, dados e entrega em js/chamados-vida.js; painel em js/chamados-painel*.js.
// Quem vê e quem pode o quê é decidido no banco: a tela só deixa de oferecer o que ele recusaria.

if (typeof BICON_PATHS !== 'undefined') Object.assign(BICON_PATHS, {
  wifi: '<path d="M5 12.5a10 10 0 0 1 14 0"/><path d="M2 9a15 15 0 0 1 20 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
  app: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="7" y1="6.5" x2="7.01" y2="6.5"/>',
})

// rascunho: mensagem começada, por chamado
// velho: mudou algo na aba Equipamentos; a ficha do chamado é relida ao voltar para ela
const CHM = { eu: null, d: null, lista: [], tela: null, abas: null, rascunho: new Map(), velho: false }
const chmRpc = (nome, dados) => db.rpc(nome, dados).then(r => r.error ? { ...r, error: { ...r.error, message: String(r.error.message || r.error).replace(/^chamado:\s*/, '') } } : r)
const chmTI = () => !!(CHM.d && CHM.d.eu.ti)
const chmCat = c => (CHM.d.categorias.find(x => x.codigo === c) || { nome: c }).nome

async function chmIniciar() {
  const usuario = await carregarUsuario()
  if (!usuario) { location.href = '../index.html'; return }
  const casca = miolo => { document.getElementById('app').innerHTML = `${gerarLayout('Chamados de TI', 'chamados')}<div class="fade-in">${miolo}</div></div></div></div>`; carregarLogosSidebar() }
  casca(skeletonBlocoHTML(8))
  const { data, error } = await chmRpc('chamados_lista')
  if (error || !data) { casca(`<p class="alert alert-danger">${esc(error ? error.message : 'Os chamados não carregaram. Recarregue a página.')}</p>`); return }
  CHM.eu = usuario.id; CHM.d = data; CHM.lista = data.chamados
  casca(imtAbasHTML('chm', 'Partes da tela', [{ id: 'chamados', rotulo: 'Chamados', icone: 'list' }, ...(chmTI() ? [{ id: 'equipamentos', rotulo: 'Equipamentos', icone: 'monitor' }, { id: 'painel', rotulo: 'Painel', icone: 'bar-chart' }] : [])]) + '<p class="mesa-nota chm-regra" id="chm-regra" hidden></p>')
  const alto = document.querySelector('.imt-alto')
  alto.after(document.getElementById('chm-regra'))
  if (!chmTI()) alto.querySelector('.imt-modos').hidden = true   // uma aba só não é aba
  CHM.tela = imtCriar({
    id: 'chml', ficha: 'chm-ficha', el: document.getElementById('chm-chamados'), acoes: document.getElementById('chm-acoes'), chave: 'siguc_chamados_tela', eu: () => CHM.eu,
    def: chmDef(data.categorias), lista: () => CHM.lista, fichaLarga: true, vaziaInteira: true, agrupar: { vez: 'De quem é a vez', prazo: 'Prazo', categoria: 'Assunto', ...(chmTI() ? { setor: 'Setor', atendente: 'Quem atende' } : {}) },
    textos: {
      lista: 'Lista de chamados', buscar: 'Buscar número, pessoa ou plaqueta…', buscarRotulo: 'Buscar chamado', detalhe: 'Chamado', todos: 'Todos', semFiltro: 'Nenhum chamado com esses filtros.', escolha: 'Escolha um chamado na lista.', detalheVazio: '',
      naoAchou: 'Chamado não encontrado ou fora do seu acesso.', antigas: (n, aberto) => aberto ? 'Esconder os encerrados' : `Mostrar ${n === 1 ? 'o encerrado' : `os ${n} encerrados`}`,
      vazia: () => chmTI() ? 'Nenhum chamado por aqui. Quando alguém pedir ajuda, aparece nesta lista e no sino.' : 'Você ainda não pediu ajuda à TI. Computador, impressora, internet, senha: abra um chamado e acompanhe por aqui.',
    },
    topoAcoes: estreita => estreita ? `<button type="button" class="imt-cab-b" data-chm="abrir" aria-label="Abrir chamado">${bico('plus')}</button>`
      : `${chmTI() ? `<button type="button" class="btn btn-secondary" data-chm="expediente">${bico('clock')} Expediente</button>` : ''}<button type="button" class="btn btn-primary" data-chm="abrir">${bico('plus')} Abrir chamado</button>`,
    linha: chmLinha, buscar: id => chmRpc('chamado_detalhe', { p_chamado: id }), cabeca: d => d.codigo, topo: chmTopo, corpo: chmCorpo,
    passo: d => { const p = chmPasso(d, CHM.eu); return p && { ...p, html: p.outra ? `<button type="button" class="btn btn-secondary chm-outra" data-imt-acao="${p.outra.acao}">${esc(p.outra.rotulo)}</button>` : '' } },
    acao: chmAcao, clique: chmClique, aoDesenhar: chmAoDesenhar, aoAbrir: id => imtEndereco({ item: id }), aoFechar: () => imtEndereco({ item: '' }),
  })
  if (chmTI()) cheCriar()
  CHM.abas = imtAbas(document.querySelector('.fade-in'), (id, perguntar) => {
    if (perguntar) return Promise.all([CHM.tela.podeDescartar(), !chmTI() || CHE.tela.podeDescartar()]).then(l => l.every(Boolean))
    CHM.tela.mostrar(id === 'chamados')
    if (chmTI()) { CHE.tela.mostrar(id === 'equipamentos'); if (id === 'equipamentos') cheAbrirAba(); else if (id === 'painel') chpMostrar() }
    chmFraseTela(id)
    if (id === 'chamados' && CHM.velho) { CHM.velho = false; chmReler(CHM.tela.sel) }
  })
  const { ver, item, abrir, equipamento, numero, garantia } = imtLerEndereco()
  imtEndereco({ abrir: '', equipamento: '', numero: '', garantia: '' })
  if (garantia && chmTI()) CHE.tela.filtro.garantia = 'acabando'   // vem do aviso do sino
  CHE.pedido = equipamento || ''
  await CHM.abas.ir(equipamento && chmTI() ? 'equipamentos' : item ? 'chamados' : ver)
  chmComEncerrados(item)
  CHM.tela.desenhar(item)
  if (abrir) chmAbrir({ numero })
  // a fila anda sozinha com a tela à vista; a ficha aberta e o que está sendo digitado ficam como estão
  setInterval(chmAtualizar, 120000)
}
async function chmAtualizar() {
  if (document.hidden) return
  const { data } = await chmRpc('chamados_lista')
  if (!data) return   // sem internet: fica o que já estava
  if (JSON.stringify(data.chamados) !== JSON.stringify(CHM.lista)) CHP.velho = true
  CHM.d = data; CHM.lista = data.chamados
  chmFraseTela(); CHM.tela.pintar()
}
// encerrado fica fora da lista até pedir: quem chegou por ele precisa vê-lo marcado
const chmComEncerrados = id => { if (CHM.lista.some(d => d.id === id && chmEncerrado(d))) CHM.tela.filtro.todas = true }
function chmFraseTela(aba = CHM.abas && CHM.abas.atual) {
  const r = chmResumo(CHM.lista), x = CHM.d.expediente, regra = document.getElementById('chm-regra')
  document.getElementById('chm-frase').textContent = aba === 'equipamentos' ? 'O que a TI cuida: configuração, onde está e o que já foi consertado.' : aba === 'painel' ? 'Quantos chegam, quanto tempo levam e o que mais quebra. Só quem atende vê.' : chmFrase(CHM.lista, chmTI())
  imtContar('chm-n-chamados', r.sua + r.chegou + r.aprovar, 'Esperando você')
  regra.hidden = !(chmTI() && !x.conferido && aba !== 'equipamentos')
  if (!regra.hidden) regra.innerHTML = `O prazo está contando de ${esc(chmExpediente(x))}. Confira se é este o horário da TI em <button type="button" class="imt-link chm-lk" data-chm="expediente">Expediente</button>.`
}
// Depois de gravar: relê a lista e o mesmo chamado, sem voltar ao topo
async function chmReler(id, foco) {
  const { data } = await chmRpc('chamados_lista')
  if (data) { CHM.d = data; CHM.lista = data.chamados } else toast('Salvo, mas a lista não atualizou. Recarregue a página.', 'warning')
  chmFraseTela()
  if (CHE.d) CHE.velho = true
  CHP.velho = true
  chmComEncerrados(id)
  CHM.tela.pintar()
  if (!id) return
  await CHM.tela.abrir(id, { manter: true })
  const alvo = foco && document.querySelector(`#chm-ficha ${foco}`)
  if (alvo) alvo.focus({ preventScroll: true })
}

function chmLinha(d) {
  const s = chmSit(d), venceu = chmFaixa(d) === 'venceu', meu = d.solicitante && d.solicitante.id === CHM.eu, p = CHM_PRIORIDADE[d.prioridade]
  const quem = meu ? chmCat(d.categoria) : `${d.solicitante ? d.solicitante.nome : 'Conta apagada'}${d.setor ? ` · ${d.setor}` : ''}`
  return { nome: d.titulo, titulo: d.titulo, meta: `<span class="imt-prot">${esc(d.codigo)}</span> · ${chmEncerrado(d) || p.ordem > 1 ? '' : `<b class="imt-${p.nivel}">${p.rotulo}</b> · `}${esc(quem)}`, sit: d.espera_resposta ? 'Escreveu e espera resposta' : s.rotulo, nivel: d.espera_resposta ? 'alerta' : s.nivel,
    extra: `<span class="${venceu ? 'imt-erro' : ''}">${esc(chmPrazoTexto(d))}</span>` }
}

// ── Ficha ───────────────────────────────────────────────────────────
function chmTopo(d) {
  const s = chmSit(d), p = CHM_PRIORIDADE[d.prioridade], venceu = chmFaixa(d) === 'venceu'
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(d.titulo)}</h4>
    <p class="imt-meta">${esc(chmCat(d.categoria))} · ${d.solicitante && d.solicitante.id === CHM.eu ? 'pedido por você' : `de ${esc(chmNome(d.solicitante, CHM.eu))}`}${d.setor ? ` · ${esc(d.setor)}` : ''}${d.origem === 'qr' ? ' · pelo QR Code, sem conta' : ''}</p>
    <p class="imt-det-sit"><span class="imt-${s.nivel}">${esc(s.rotulo)}</span>, prioridade <span class="imt-${p.nivel}">${p.rotulo.toLowerCase()}</span> · <span class="${venceu ? 'imt-erro' : 'imt-neutro'}">${esc(chmPrazoTexto(d))}</span></p></header>`
}
const chmArquivo = x => `<button type="button" class="btn btn-sm btn-secondary" data-chm-arquivo="${esc(x.caminho)}">${bico('paperclip')} ${esc(x.nome)}</button>`
const chmEhFoto = x => /\.(jpe?g|png|webp)$/i.test(x.caminho)
const chmUrl = caminho => db.storage.from('chamados').getPublicUrl(caminho).data.publicUrl   // vale como endereço; o acesso é assinado na hora
const chmAnexosHTML = l => { const f = l.filter(chmEhFoto), o = l.filter(x => !chmEhFoto(x)); return `${f.length ? imtFotos(f.map(x => [x.nome, chmUrl(x.caminho)])) : ''}${o.length ? `<div class="imt-docs">${o.map(chmArquivo).join('')}</div>` : ''}` }

function chmCorpo(d) {
  const fases = chmFases(d), p = d.pode, soltos = d.anexos.filter(x => !x.mensagem)
  const conversa = d.mensagens.map(m => {
    const autor = m.autor ? (m.autor.id === CHM.eu ? 'Você' : m.autor.nome) : 'Conta apagada', rot = m.interna ? 'Só a TI vê' : CHM_FALA[m.tipo]
    return `<li class="${m.interna ? 'interna' : m.da_ti ? 'da-ti' : ''}"><p class="imt-meta">${esc(autor)}${m.da_ti && !m.interna ? ' (TI)' : ''} · ${imtDataHora(m.criado_em)}${rot ? ` · <b>${rot}</b>` : ''}</p><p class="chm-fala">${esc(m.texto)}</p>${chmAnexosHTML(d.anexos.filter(x => x.mensagem === m.id))}</li>`
  }).join('')
  const equip = d.equipamentos.map(e => `<li><span>${chmTI() ? `<button type="button" class="imt-link chm-lk" data-chm-equip="${esc(e.id)}">${esc(chmEquipNome(e))}</button>` : `<b>${esc(chmEquipNome(e))}</b>`}<span class="imt-meta">${esc(chmMaiuscula(chmEquipNum(e)))}</span>${chvLinhas(e)}</span>${p.equipamento ? `<button type="button" class="btn btn-sm btn-ghost" data-chm-soltar="${esc(e.id)}" aria-label="Tirar deste chamado: ${esc(chmEquipNome(e))}">${bico('x')}</button>` : ''}</li>`).join('')
  const nota = d.nota ? `${d.nota} de 5 (${CHM_NOTA[d.nota].toLowerCase()})` : ''
  return `<div class="imt-resto">
    ${fases.length ? `<ol class="chm-fases" aria-label="Fases do chamado">${fases.map(f => `<li class="${f.estado}"${f.estado === 'agora' ? ' aria-current="step"' : ''}><span class="chm-bola">${f.estado === 'feito' ? bico('check') : ''}</span><b>${f.rotulo}</b><span>${f.em ? esc(chmQuando(f.em)) : ''}</span></li>`).join('')}</ol>` : ''}
    ${d.descricao || soltos.length ? imtSec('O pedido', `${d.descricao ? `<p class="chm-fala">${esc(d.descricao)}</p>` : ''}${chmAnexosHTML(soltos)}`) : ''}
    ${imtSec('Conversa', `${conversa ? `<ul class="chm-conversa">${conversa}</ul>` : p.comentar ? '' : '<p class="imt-nota imt-nota-1">Ninguém escreveu.</p>'}${p.comentar ? `<form class="chm-comentar" id="chm-comentar"><textarea id="chm-mensagem" class="form-control" rows="2" maxlength="4000" placeholder="Escreva uma mensagem" aria-label="Mensagem"></textarea>
      ${chmArquivosHTML('chm-msg-arq')}${p.interna ? '<label class="imt-check"><input type="checkbox" id="chm-interna"> Só a TI vê</label>' : ''}<button type="submit" class="btn btn-secondary">Enviar</button></form>` : ''}`)}</div>
  <div class="imt-lado">
    ${imtSec('Equipamento', `${equip ? `<ul class="cad-itens">${equip}</ul>` : `<p class="imt-nota imt-nota-1">${d.plaqueta ? '' : 'Nenhum ligado a este chamado.'}</p>`}
      ${d.plaqueta ? `<p class="mesa-nota">A pessoa informou o número <b>${esc(d.plaqueta)}</b>, que não está no cadastro.</p>` : ''}${p.equipamento ? `<div class="imt-docs">${d.plaqueta && chmTI() ? `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="cadastrar-equip">${bico('plus')} Cadastrar o ${esc(d.plaqueta)}</button>` : ''}<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="ligar-equip">${bico('link')} Ligar equipamento</button></div>` : ''}`)}
    ${imtSec('Dados', imtDl([['Quem atende', d.atendente ? esc(chmMaiuscula(chmNome(d.atendente, CHM.eu))) : ['recebido', 'aprovacao'].includes(d.situacao) ? 'Ninguém ainda' : ''], ['Quem pediu', d.solicitante && d.solicitante.id !== CHM.eu ? esc(d.solicitante.nome) : ''], ['Aberto por', d.aberto_por ? esc(chmMaiuscula(chmNome(d.aberto_por, CHM.eu))) : ''],
      ['Contato', esc(d.contato || '')], ['Lugar', esc(d.local || '')], ['Por que esta prioridade', d.situacao === 'aprovacao' ? '' : esc(chmPorque(d))], ['Resolver até', d.prazo_solucao && !d.parado && ['recebido', 'analise', 'atendimento'].includes(d.situacao) ? esc(chmQuando(d.prazo_solucao)) : ''], ['Reaberto', d.reaberturas ? `${d.reaberturas} ${d.reaberturas === 1 ? 'vez' : 'vezes'}` : ''], ['Nota', nota]]))}
    ${imtSec('Mais opções', `<div class="imt-docs chm-opcoes">${chmOutras(d, CHM.eu).map(o => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${o.acao}">${bico(o.icone)} ${esc(o.rotulo)}</button>`).join('')}</div>`)}
    ${chmHistoricoHTML(d.historico)}</div>`
}
const chmHistoricoHTML = l => `<details class="imt-sec chm-historico"><summary>${bico('chevron-right')}Histórico (${l.length})</summary><ol class="imt-evs">${l.map(e => `<li class="imt-ev"><div class="imt-ev-quando">${imtDataHora(e.criado_em)}</div><div class="imt-ev-txt">${esc(e.autor)} ${esc(e.texto)}${e.motivo ? `.<br>Motivo: ${esc(e.motivo)}` : ''}</div></li>`).join('')}</ol></details>`

// A mensagem começada volta, o formulário grava, as fotos são assinadas
function chmAoDesenhar(ficha) {
  const d = CHM.tela.det, campo = ficha.querySelector('#chm-mensagem'), arq = ficha.querySelector('#chm-msg-arq')
  imtAssinar(ficha)
  if (!campo) return
  campo.value = CHM.rascunho.get(d.id) || ''
  campo.addEventListener('input', () => CHM.rascunho.set(d.id, campo.value))
  arq.addEventListener('change', () => chmArquivosNomes(arq))
  ficha.querySelector('#chm-comentar').addEventListener('submit', async ev => {
    ev.preventDefault()
    if (!campo.value.trim()) { toast(arq.files.length ? 'Escreva algo junto com o arquivo.' : 'Escreva a mensagem.', 'warning'); campo.focus(); return }
    const interna = !!(ficha.querySelector('#chm-interna') || {}).checked
    if (await chmGravarCom(ev.submitter || ficha.querySelector('#chm-comentar [type=submit]'), d.id, arq, () => chmRpc('chamado_comentar', { p_chamado: d.id, p_texto: campo.value, p_interna: interna }), interna ? 'Anotado. Só a TI vê.' : 'Mensagem enviada.')) { CHM.rascunho.delete(d.id); chmReler(d.id, '#chm-mensagem') }
  })
}

function chmClique(ev) {
  const t = ev.target.closest('[data-chm],[data-chm-arquivo],[data-chm-equip],[data-chm-soltar]')
  if (!t) return
  const ds = t.dataset, d = CHM.tela.det
  if (ds.chm === 'abrir') chmAbrir()
  else if (ds.chm === 'expediente') chmExpedienteMudar()
  else if (ds.chmArquivo) chmAbrirArquivo(ds.chmArquivo, t)
  else if (ds.chmEquip) cheVer(ds.chmEquip)
  else if (ds.chmSoltar) chmLigar(d, ds.chmSoltar, false, t)
}
document.addEventListener('click', ev => { if (ev.target.closest && ev.target.closest('#chm-regra [data-chm]')) chmExpedienteMudar() })

// ── Ações ───────────────────────────────────────────────────────────
const chmFazer = (d, acao, p = {}) => chmRpc('chamado_acao', { p_chamado: d.id, p_acao: acao, p })
async function chmLigar(d, id, ligar, botao) {
  if (await imtGravar(botao, () => chmRpc('chamado_equipamento_ligar', { p_chamado: d.id, p_equipamento: id, p_ligar: ligar }), ligar ? 'Equipamento ligado ao chamado.' : 'Equipamento tirado do chamado.')) { chmReler(d.id); return true }
}
async function chmAcao(a, d, b) {
  const T = CHM.tela
  if (a === 'link') { imtCopiar(`${location.origin}${location.pathname}?item=${d.id}`, b); return }
  if (a === 'link-fora') { imtCopiar(location.origin + location.pathname.replace(/[^/]*$/, `chamado-qr.html?c=${d.acompanhar}`), b); return }
  if (a === 'responder') { const c = document.getElementById('chm-mensagem'); c.focus(); c.scrollIntoView({ block: 'center' }); return }
  if (a === 'cadastrar-equip') { cheNovo({ tombamento: d.plaqueta, chamado: d.id, setor: d.setor }); return }
  if (a === 'assumir' || a === 'comecar') { if (await imtGravar(b, () => chmFazer(d, a), a === 'assumir' ? 'O chamado é seu. Quem pediu foi avisado.' : 'Atendimento começado.')) chmReler(d.id); return }
  if (a === 'ligar-equip') { chmLigarForm(d); return }
  if (a === 'passar') {
    const l = CHM.d.equipe.filter(p => !d.atendente || p.id !== d.atendente.id)
    if (!l.length) { sigucAviso({ titulo: 'Não há a quem passar', texto: 'Quem atende é o responsável pela DITEC, o substituto dele e o Super Admin. O responsável se registra em Estrutura Organizacional.' }); return }
    const j = T.formulario('Passar para um colega', `${imtRot('chm-para', 'Quem vai atender')}<select id="chm-para" class="form-control"><option value="">Escolher…</option>${l.map(p => `<option value="${esc(p.id)}">${esc(chmMaiuscula(chmNome(p, CHM.eu)))}</option>`).join('')}</select>${imtRot('chm-texto', 'Recado', true)}<textarea id="chm-texto" class="form-control" rows="2" maxlength="1000"></textarea>`, 'Passar')
    j.ok.addEventListener('click', async () => {
      const para = j.el.querySelector('#chm-para').value
      if (!para) { toast('Escolha quem vai atender.', 'warning'); return }
      if (await imtGravar(j.ok, () => chmFazer(d, a, { para, texto: j.el.querySelector('#chm-texto').value }), 'Passado. O colega foi avisado.')) { j.fechar(); chmReler(d.id) }
    })
    return
  }
  if (a in CHV_ACAO) { CHV_ACAO[a](d, b); return }
  if (a === 'parar') {
    const chute = d.categoria === 'novo' ? 'peca' : 'pessoa'
    const j = T.formulario('O que o chamado está esperando?', `<div class="chm-escolha" role="radiogroup" aria-label="O que está esperando">${Object.entries(CHM_PARADO).map(([k, x], i) => `<label class="imt-check"><input type="radio" name="chm-motivo" value="${k}"${k === chute ? ' checked' : ''}> ${x.escolha}</label>`).join('')}</div>
      ${chvSaidaHTML(d)}<div id="chm-rot">${imtRot('chm-texto', CHM_PARADO[chute].campo)}</div><textarea id="chm-texto" class="form-control" rows="3" maxlength="4000"></textarea><p class="imt-nota">${d.origem === 'qr' ? `${esc(d.solicitante.nome)} não tem conta e não recebe aviso: ligue para ${esc(d.contato)} ou mande o link do chamado.` : 'Quem pediu recebe este texto.'} O prazo para de contar até você retomar. Se a espera é pela resposta, ele volta sozinho quando ela chega.</p>`, 'Avisar')
    const motivo = () => j.el.querySelector('[name=chm-motivo]:checked').value
    const pintar = () => { j.el.querySelector('#chm-rot label').textContent = chvSaidaPintar(j.el, d, motivo() === 'assistencia') ? 'O que precisa ser feito' : CHM_PARADO[motivo()].campo }
    j.el.addEventListener('change', pintar); pintar()
    j.ok.addEventListener('click', async () => {
      const saida = motivo() === 'assistencia' ? chvSaidaLer(j.el) : {}
      if (saida && await imtGravar(j.ok, () => chmFazer(d, a, { motivo: motivo(), texto: j.el.querySelector('#chm-texto').value, ...saida }), saida.equipamentos ? 'Saída para o conserto registrada. O prazo parou de contar.' : 'Avisado. O prazo parou de contar.')) { j.fechar(); chmReler(d.id) }
    })
    return
  }
  if (a === 'ajustar') {
    const op = (l, v) => l.map(([k, r]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(r)}</option>`).join('')
    const j = T.formulario('Mudar assunto ou prioridade', `${imtRot('chm-cat', 'Assunto')}<select id="chm-cat" class="form-control">${op(CHM.d.categorias.filter(c => c.ativo || c.codigo === d.categoria).map(c => [c.codigo, c.nome]), d.categoria)}</select>
      ${imtRot('chm-pri', 'Prioridade')}<select id="chm-pri" class="form-control">${op(Object.entries(CHM_PRIORIDADE).map(([k, x]) => [k, `${x.rotulo}: ${chmRegra(k)}`]), d.prioridade)}</select>${imtRot('chm-texto', 'Por que mudou')}<textarea id="chm-texto" class="form-control" rows="2" maxlength="500"></textarea>`, 'Salvar')
    const v = id => j.el.querySelector('#' + id).value
    j.ok.addEventListener('click', async () => { if (await imtGravar(j.ok, () => chmFazer(d, a, { categoria: v('chm-cat'), prioridade: v('chm-pri'), texto: v('chm-texto') }), 'Salvo. O prazo segue a prioridade nova.')) { j.fechar(); chmReler(d.id) } })
    return
  }
  if (a === 'confirmar') {
    const j = T.formulario('Como foi o atendimento?', `<div class="chm-notas" role="radiogroup" aria-label="Nota">${CHM_NOTA.slice(1).map((r, i) => `<label><input type="radio" name="chm-nota" value="${i + 1}"><b>${i + 1}</b><span>${r}</span></label>`).join('')}</div>${imtRot('chm-texto', 'Quer dizer algo?', true)}<textarea id="chm-texto" class="form-control" rows="2" maxlength="1000"></textarea>`, 'Encerrar o chamado')
    j.ok.addEventListener('click', async () => {
      const n = j.el.querySelector('[name=chm-nota]:checked')
      if (await imtGravar(j.ok, () => chmFazer(d, a, { nota: n ? +n.value : null, texto: j.el.querySelector('#chm-texto').value }), 'Encerrado. Obrigado por confirmar.')) { j.fechar(); chmReler(d.id) }
    })
    return
  }
  const x = CHM_ACAO[a], j = T.formulario(x.titulo, `${imtRot('chm-texto', x.campo, x.opcional)}<textarea id="chm-texto" class="form-control" rows="3" maxlength="4000"></textarea>${x.arquivos ? chmArquivosHTML('chm-ac-arq') : ''}`, x.ok, x.perigo)
  const arq = j.el.querySelector('[type=file]')
  if (arq) arq.addEventListener('change', () => chmArquivosNomes(arq))
  j.ok.addEventListener('click', async () => { if (await chmGravarCom(j.ok, d.id, arq, () => chmFazer(d, a, { texto: j.el.querySelector('#chm-texto').value }), x.certo)) { j.fechar(); chmReler(d.id) } })
}
const chmRegra = k => { const r = CHM.d.prioridades[k]; return `responder em ${chmPrazoRegra(r.resposta_min, r.resposta_dias)}, resolver em ${chmPrazoRegra(r.solucao_min, r.solucao_dias)}` }

// Achar pelo número. A resposta diz só o que é, nunca com quem está.
function chmLigarForm(d) {
  const j = CHM.tela.formulario('Ligar equipamento', `${imtRot('chm-num', 'Número da plaqueta ou da série')}<div class="chm-achar"><input id="chm-num" class="form-control" maxlength="80" autocomplete="off"><button type="button" class="btn btn-secondary" id="chm-buscar">Procurar</button></div>${chmQrHTML('chm-ler')}<div id="chm-achado" role="status"></div>`, '')
  const num = j.el.querySelector('#chm-num'), onde = j.el.querySelector('#chm-achado')
  const procurar = async () => {
    if (!num.value.trim()) { num.focus(); return }
    onde.innerHTML = '<p class="imt-nota">Procurando…</p>'
    const { data, error } = await chmRpc('chamado_equipamento_achar', { p_numero: num.value })
    onde.innerHTML = error ? `<p class="imt-nota imt-erro">${esc(error.message)}</p>` : data ? `<p class="chm-achei"><span><b>${esc(chmEquipNome(data))}</b><span class="imt-meta">${esc(chmMaiuscula(chmEquipNum(data)))}</span></span><button type="button" class="btn imt-btn-ouro" id="chm-este">Ligar este</button></p>`
      : `<p class="imt-nota">Nenhum equipamento com este número.${chmTI() ? '' : ' Escreva o número na conversa: a TI cadastra.'}</p>${chmTI() ? `<button type="button" class="btn btn-sm btn-secondary" id="chm-cadastrar">${bico('plus')} Cadastrar</button>` : ''}`
    const este = onde.querySelector('#chm-este'), novo = onde.querySelector('#chm-cadastrar')
    if (este) este.addEventListener('click', async () => { if (await chmLigar(d, data.id, true, este)) j.fechar() })
    if (novo) novo.addEventListener('click', () => { const tombamento = num.value; j.fechar(); cheNovo({ tombamento, chamado: d.id, setor: d.setor }) })
  }
  j.el.querySelector('#chm-buscar').addEventListener('click', procurar)
  chmQrLigar(j.el, '#chm-ler', num, procurar)
  num.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); procurar() } })
}

function chmExpedienteMudar() {
  const x = CHM.d.expediente, campo = (id, rot, v) => `<div>${imtRot(id, rot)}<input id="${id}" class="form-control" type="time" value="${esc(v || '')}"></div>`
  const j = imtJanela('Expediente da TI', `<p class="imt-nota imt-nota-1">O prazo dos chamados só conta neste horário, de segunda a sexta, fora dos feriados nacionais.</p><div class="cad-grade">${campo('chm-mi', 'Começa', x.manha_ini)}${campo('chm-mf', 'Termina', x.manha_fim)}${campo('chm-ti', 'Volta à tarde', x.tarde_ini)}${campo('chm-tf', 'Termina', x.tarde_fim)}</div>
    <p class="imt-nota">Se o expediente é corrido, deixe a tarde em branco. Ao salvar, o prazo dos chamados abertos passa a seguir este horário.</p>
    <h3 class="cad-sec">Prazos</h3>${imtDl(Object.entries(CHM_PRIORIDADE).map(([k, p]) => [p.rotulo, esc(chmMaiuscula(chmRegra(k)))]))}`, x.conferido ? 'Salvar' : 'Confirmar o horário', 480)
  const v = id => j.el.querySelector('#' + id).value
  j.ok.addEventListener('click', async () => { if (await imtGravar(j.ok, () => chmRpc('chamado_expediente_salvar', { p: { manha_ini: v('chm-mi'), manha_fim: v('chm-mf'), tarde_ini: v('chm-ti'), tarde_fim: v('chm-tf') } }), 'Expediente salvo.')) { j.fechar(); chmReler(CHM.tela.sel) } })
}

// ── Ler o adesivo com a câmera ──
const chmLerQr = async () => chmLerCodigo(await qrScannerAbrir({ titulo: 'Ler o QR Code', dica: 'Aponte para o adesivo colado no equipamento.' }))
const chmQrHTML = id => qrScannerSuportado() ? `<button type="button" class="btn btn-sm btn-secondary chm-qr" id="${id}">${bico('qr')} Ler o QR Code</button>` : ''
function chmQrLigar(raiz, sel, campo, depois) {
  const b = raiz.querySelector(sel)
  if (b) b.addEventListener('click', async () => { const lido = await chmLerQr(); if (lido) { campo.value = lido; campo.dispatchEvent(new Event('input', { bubbles: true })); depois() } })
}

// ── Arquivos ────────────────────────────────────────────────────────
const chmArquivosHTML = (id, rotulo) => `<div class="chm-anexar"><label class="btn btn-sm btn-secondary">${bico('camera')} ${rotulo || 'Foto ou arquivo'}<input type="file" id="${id}" class="imt-so-leitor" multiple accept="${Object.keys(CHM_ARQUIVOS).map(e => '.' + e).join(',')}"></label><span class="imt-meta" role="status"></span></div>`
const chmArquivosNomes = campo => { campo.closest('.chm-anexar').querySelector('[role=status]').textContent = [...campo.files].map(f => f.name).join(', ') }
// Confere tudo ANTES de gravar: texto salvo com arquivo recusado confunde. Foto sai menor e sem o lugar gravado nela.
async function chmPreparar(campo) {
  const l = []
  for (const f of campo ? campo.files : []) {
    const ext = chmExt(f.name), foto = /^image\//.test(CHM_ARQUIVOS[ext] || '')
    if (!CHM_ARQUIVOS[ext]) throw new Error(`"${f.name}" não é um tipo aceito. Use foto, PDF, Word, Excel, texto ou ZIP.`)
    const corpo = foto && typeof otimizarFoto === 'function' ? await otimizarFoto(f) : f
    if (corpo.size > CHM_MB * 1048576) throw new Error(`"${f.name}" passa de ${CHM_MB} MB.`)
    if (!corpo.size) throw new Error(`"${f.name}" está vazio.`)
    l.push({ nome: f.name, corpo, ext: foto ? fotoExtDoTipo(corpo, ext) : ext, tipo: foto ? corpo.type || CHM_ARQUIVOS[ext] : CHM_ARQUIVOS[ext] })
  }
  return l
}
// Grava o texto e depois os arquivos, na mensagem que o banco devolveu. Arquivo que falhou é dito: o texto já está salvo.
async function chmGravarCom(botao, chamado, campo, gravar, certo, solto) {
  const falhas = []
  const ok = await imtGravar(botao, async () => {
    const l = await chmPreparar(campo), r = await gravar()
    if (!r.error) for (const a of l) {
      const caminho = `${chamado}/${crypto.randomUUID()}.${a.ext}`
      let { error } = await db.storage.from('chamados').upload(caminho, a.corpo, { contentType: a.tipo, upsert: false })
      if (!error) ({ error } = await chmRpc('chamado_anexar', { p_chamado: chamado, p_caminho: caminho, p_nome: a.nome, p_mensagem: solto ? null : r.data }))
      if (error) falhas.push(`${a.nome} (${error.message})`)
    }
    return r
  }, certo)
  if (falhas.length) toast(`O texto foi salvo, mas o arquivo não foi enviado: ${falhas.join('; ')}`, 'error')
  return ok
}
// A aba abre no próprio clique (senão o navegador bloqueia) e recebe o endereço quando ele chega
async function chmAbrirArquivo(caminho, b) {
  const volta = btnEspera(b), aba = window.open('', '_blank')
  const { data, error } = await db.storage.from('chamados').createSignedUrl(caminho, 300)
  volta()
  if (error || !data) { if (aba) aba.close(); toast('O arquivo não abriu. Tente de novo.', 'error'); return }
  if (aba) { aba.opener = null; aba.location.replace(data.signedUrl) } else location.assign(data.signedUrl)
}
