// Painel de Tarefas — comunicados com ciência. Prefixo tc. Migration 452.
// Enviado não muda: por isso escrever salva um rascunho, e o envio é um segundo passo, com o texto e o número de pessoas à vista.

const TC = { dados: { lista: [], setores: [], pessoas: [] }, tela: null }
const TC_GRUPO = { falta: { rotulo: 'Falta a sua ciência', curto: 'Falta ciência', urgente: true }, rascunho: { rotulo: 'Ainda não enviados', curto: 'Não enviados' }, meu: { rotulo: 'Enviados por você', curto: 'Enviados' }, ciente: { rotulo: 'Você já confirmou', curto: 'Confirmados' }, outros: { rotulo: 'Outros comunicados', curto: 'Outros' } }
const tcGrupo = d => d.situacao !== 'enviado' ? 'rascunho' : d.recebi && !d.ciente_em ? 'falta' : d.meu ? 'meu' : d.recebi ? 'ciente' : 'outros'
const tcDef = {
  campos: { grupo: { titulo: 'Mostrar', valor: tcGrupo, opcoes: TC_GRUPO }, autor: { titulo: 'Quem enviou', todos: 'Qualquer pessoa', valor: d => d.autor, nome: d => d.autor } },
  texto: d => `${d.titulo} ${d.autor}`,
}
const _tcFaltam = d => d.n - d.cientes

function tcCriar() {
  TC.tela = imtCriar({
    id: 'com', ficha: 'tc-ficha', el: document.getElementById('tf-comunicados'), acoes: document.getElementById('tf-acoes'), chave: 'siguc_comunicados_tela', eu: () => TF.eu, def: tcDef, lista: () => TC.dados.lista, fichaLarga: true, vaziaInteira: true, agrupar: { grupo: 'Situação', autor: 'Quem enviou' },
    textos: { lista: 'Lista de comunicados', buscar: 'Buscar comunicado…', buscarRotulo: 'Buscar comunicado', detalhe: 'Comunicado', todos: 'Todos', semFiltro: 'Nenhum comunicado com esses filtros.', escolha: 'Escolha um comunicado na lista.', detalheVazio: '', naoAchou: 'Comunicado não encontrado ou fora do seu acesso.', antigas: () => '',
      vazia: () => TC.dados.envia ? 'Nenhum comunicado por aqui. O que você enviar aparece nesta tela, com quem já confirmou.' : 'Nenhum comunicado para você.' },
    topoAcoes: estreita => !TC.dados.envia ? '' : estreita ? `<button type="button" class="imt-cab-b" data-tc="novo" aria-label="Novo comunicado">${bico('plus')}</button>` : `<button type="button" class="btn btn-primary" data-tc="novo">${bico('plus')} Novo comunicado</button>`,
    linha: d => {
      const g = tcGrupo(d), [sit, nivel] = g === 'falta' ? ['Falta a ciência', 'alerta'] : g === 'rascunho' ? (d.situacao === 'agendado' ? ['Agendado', 'info'] : ['Rascunho', 'neutro']) : d.n !== undefined && !(d.recebi && !d.meu) ? [`${d.cientes} de ${d.n} ${d.n === 1 ? 'ciente' : 'cientes'}`, _tcFaltam(d) ? 'info' : 'feito'] : ['Ciente', 'feito']
      return { nome: d.titulo, titulo: d.titulo, meta: `${d.meu ? 'De você' : `De ${esc(d.autor)}`}${d.retificado_por ? ' · corrigido depois' : ''}`, sit, nivel, extra: esc(d.situacao === 'agendado' ? `sai em ${imtDataHora(d.enviar_em)}` : tarDia(tarLocal(d.enviado_em || d.criado_em), imtDia())) }
    },
    buscar: id => tfRpc('comunicado_abrir', { p_comunicado: id }), cabeca: () => 'Comunicado', topo: tcTopo, corpo: tcCorpo,
    passo: d => { const p = tcPasso(d); return p && { ...p, html: p.outra ? `<button type="button" class="btn btn-secondary tf-outra" data-imt-acao="${p.outra.acao}">${esc(p.outra.rotulo)}</button>` : '' } },
    acao: tcAcao, clique: ev => { const t = ev.target.closest('[data-tc],[data-tf-arquivo],[data-tc-abrir]'); if (!t) return; if (t.dataset.tc === 'novo') tcForm(); else if (t.dataset.tcAbrir) TC.tela.abrir(t.dataset.tcAbrir); else tfAbrirArquivo(t.dataset.tfArquivo, t) },
    aoAbrir: id => imtEndereco({ comunicado: id }), aoFechar: () => imtEndereco({ comunicado: '' }),
  })
}
async function tcCarregar(id) {
  const { data, error } = await tfRpc('comunicados_lista')
  if (error) { TC.tela.erro(`Os comunicados não carregaram: ${esc(error.message)}`); return }
  TC.dados = data
  tcContar()
  TC.tela.desenhar(id)
}
async function tcReler(id) {
  const { data } = await tfRpc('comunicados_lista')
  if (data) TC.dados = data
  tcContar()
  TC.tela.pintar()
  if (id) await TC.tela.abrir(id, { manter: true })
}
const tcContar = () => imtContar('tf-n-comunicados', TC.dados.lista.filter(d => tcGrupo(d) === 'falta').length, 'Falta a sua ciência')

const tcPara = d => {
  if (d.para_todos) return 'todos que usam o Painel de Tarefas'
  const s = TC.dados.setores.filter(x => d.para_setores.includes(x.id)).map(x => ({ id: x.id, nome: x.sigla })), p = TF.apoio.pessoas.filter(x => d.para_pessoas.includes(x.id))
  return [s.length && `${s.length === 1 ? 'o setor' : 'os setores'} ${tarNomes(s)}`, p.length && tarNomes(p, TF.eu)].filter(Boolean).join(' e ') || 'pessoas escolhidas'
}
function tcTopo(d) {
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(d.titulo)}</h4><p class="imt-meta">De ${d.meu ? 'você' : esc(d.autor)}${d.para_setores ? ` para ${esc(tcPara(d))}` : ''}${d.enviado_em ? ` · ${imtDataHora(d.enviado_em)}` : ''}</p>
    ${d.retifica ? `<p class="imt-meta">Corrige: <button type="button" class="imt-link tf-ligacao" data-tc-abrir="${esc(d.retifica.id)}">${esc(d.retifica.titulo)}</button></p>` : ''}</header>`
}
function tcPasso(d) {
  if (d.situacao !== 'enviado') {
    const n = tarQtd(d.vai_para, 'pessoa', 'pessoas'), agendado = d.situacao === 'agendado'
    return { texto: agendado ? `Sai em ${imtDataHora(d.enviar_em)}, para ${n}.` : `Confira o texto. Vai para ${n}, e depois de enviado não muda.`, acao: 'enviar', rotulo: agendado ? 'Enviar agora' : `Enviar para ${n}`, outra: agendado ? { acao: 'voltar', rotulo: 'Desmarcar o envio' } : { acao: 'agendar', rotulo: 'Agendar' } }
  }
  if (d.recebi && !d.ciente_em) return { texto: d.retificado_por ? 'Este comunicado foi corrigido depois. Confirme que leu e veja também o novo.' : 'Leia e confirme que tomou ciência.', acao: 'ciente', rotulo: 'Estou ciente' }
  if (d.recebi && !d.meu) return { texto: `Você confirmou em ${imtDataHora(d.ciente_em)}.` }
  if (!_tcFaltam(d)) return { texto: d.n === 1 ? 'A pessoa confirmou.' : `Todas as ${d.n} pessoas confirmaram.` }
  const texto = `${d.cientes} de ${d.n} confirmaram. ${_tcFaltam(d) === 1 ? 'Falta 1' : `Faltam ${_tcFaltam(d)}`}.`, ha = d.lembrado_em ? Date.now() - Date.parse(d.lembrado_em) : Infinity
  return ha < 36e5 ? { texto: `${texto} O último lembrete saiu às ${trHoraDe(d.lembrado_em)}; o próximo, uma hora depois.` } : { texto, acao: 'lembrar', rotulo: 'Lembrar quem falta' }
}
function tcCorpo(d) {
  const b = (acao, icone, rotulo) => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${acao}">${bico(icone)} ${rotulo}</button>`, meu = d.meu && d.situacao === 'enviado', aberto = d.situacao !== 'enviado'
  const pessoa = p => `<li><span>${esc(p.nome)}</span><span class="imt-meta imt-${p.ciente_em ? 'feito' : 'neutro'}">${p.ciente_em ? `Ciente em ${imtDataHora(p.ciente_em)}` : p.lido_em ? 'Abriu, não confirmou' : 'Não abriu'}</span></li>`
  const pessoas = d.pessoas && d.pessoas.length ? imtSec(`Quem recebeu (${d.cientes} de ${d.n} cientes)`, `<ul class="tr-pessoas">${[...d.pessoas].sort((x, y) => !!x.ciente_em - !!y.ciente_em).map(pessoa).join('')}</ul>`) : ''
  return `<div class="imt-resto"><section class="imt-sec">${d.retificado_por ? `<p class="imt-alerta tc-corrigido">Corrigido por: <button type="button" class="imt-link tf-ligacao" data-tc-abrir="${esc(d.retificado_por.id)}">${esc(d.retificado_por.titulo)}</button></p>` : ''}<p class="tf-fala tc-texto">${esc(d.texto)}</p>
      ${d.anexos.length ? `<div class="imt-docs">${d.anexos.map(a => `<button type="button" class="btn btn-sm btn-secondary" data-tf-arquivo="${esc(a.caminho)}">${bico('paperclip')} ${esc(a.nome)}</button>`).join('')}</div>` : ''}</section>${pessoas}</div>
    <div class="imt-lado">${imtSec('Mais opções', `<div class="imt-docs tf-opcoes">${aberto ? b('editar', 'edit', 'Editar') + b('descartar', 'trash', 'Descartar') : ''}${meu ? b('retificar', 'edit', 'Corrigir com um novo') : ''}${aberto ? '' : b('link', 'link', 'Copiar o link')}</div>`)}</div>`
}

const _tcRpc = (nome, args) => () => tfRpc(nome, args)
async function tcAcao(a, d, b) {
  if (a === 'link') return imtCopiar(`${location.origin}${location.pathname}?comunicado=${d.id}`, b)
  if (a === 'editar') return tcForm(d)
  if (a === 'retificar') return tcForm(null, d)
  if (a === 'agendar') return tcAgendar(d)
  if (a === 'descartar' && !(await sigucConfirmar({ titulo: 'Descartar este comunicado?', texto: 'Ele ainda não foi enviado. O texto não volta.', ok: 'Descartar', cancelar: 'Voltar', perigo: true }))) return
  const [chamada, certo] = {
    ciente: [_tcRpc('comunicado_ciente', { p_comunicado: d.id }), 'Ciência registrada.'], enviar: [_tcRpc('comunicado_enviar', { p_comunicado: d.id, p_quando: null }), 'Comunicado enviado.'], lembrar: [_tcRpc('comunicado_lembrar', { p_comunicado: d.id }), 'Lembrete enviado no sino.'],
    voltar: [_tcRpc('comunicado_mudar', { p_comunicado: d.id, p_acao: 'voltar' }), 'O envio foi desmarcado.'], descartar: [_tcRpc('comunicado_mudar', { p_comunicado: d.id, p_acao: 'descartar' }), 'Comunicado descartado.'] }[a]
  if (await imtGravar(b, chamada, certo)) { if (a === 'descartar') { TC.tela.fechar(); imtEndereco({ comunicado: '' }); TC.tela.sel = null } tcReler(a === 'descartar' ? null : d.id) }
}
function tcAgendar(d) {
  const j = TC.tela.formulario('Agendar o envio', `<div class="tf-linha"><div>${imtRot('tc-dia', 'Dia')}<input id="tc-dia" class="form-control tf-data" type="date" min="${imtDia()}"></div><div>${imtRot('tc-hora', 'Hora')}<input id="tc-hora" class="form-control tf-data" type="time" value="08:00"></div></div><p class="imt-nota">Sai em até 5 minutos depois da hora marcada.</p>`, 'Agendar')
  j.ok.addEventListener('click', async () => {
    const dia = j.el.querySelector('#tc-dia').value, hora = j.el.querySelector('#tc-hora').value
    if (!dia || !hora) { toast('Escolha o dia e a hora.', 'warning'); return }
    if (await imtGravar(j.ok, _tcRpc('comunicado_enviar', { p_comunicado: d.id, p_quando: `${dia}T${hora}:00-05:00` }), 'Envio agendado.')) { j.fechar(); tcReler(d.id) }   // hora do Acre
  })
}

// d = rascunho em edição; corrige = o enviado que este vai corrigir
function tcForm(d, corrige) {
  const x = d || corrige || {}, setores = x.para_setores || (TC.dados.setores.length === 1 ? [TC.dados.setores[0].id] : []), modo = x.para_todos ? 'todos' : (x.para_pessoas || []).length ? 'pessoas' : 'setores'
  const op = (v, r) => `<label class="imt-check"><input type="radio" name="tc-para" value="${v}"${v === modo ? ' checked' : ''}> ${r}</label>`
  const j = imtJanela(d ? 'Editar o comunicado' : corrige ? 'Corrigir com um novo comunicado' : 'Novo comunicado', `<div class="tf-form">${corrige ? `<p class="imt-nota imt-nota-1">O primeiro continua na lista, com um aviso de que foi corrigido por este.</p>` : ''}${imtRot('tc-titulo', 'Título')}<input id="tc-titulo" class="form-control" maxlength="160" value="${esc(x.titulo || '')}">
    ${imtRot('tc-texto', 'Texto')}<textarea id="tc-texto" class="form-control" rows="8" maxlength="8000">${esc(x.texto || '')}</textarea>
    <fieldset class="tc-para"><legend class="imt-rot">Para quem</legend><div class="tc-modos">${op('setores', TC.dados.setores.length === 1 ? `Todo o ${esc(TC.dados.setores[0].sigla)}` : 'Setores')}${op('pessoas', 'Pessoas')}${TC.dados.todos ? op('todos', 'Todos') : ''}</div>
      <div data-modo="setores" class="tc-setores"${TC.dados.setores.length === 1 ? ' data-um' : ''}>${TC.dados.setores.map(s => `<label class="imt-check" title="${esc(s.nome)}"><input type="checkbox" value="${esc(s.id)}"${setores.includes(s.id) ? ' checked' : ''}> ${esc(s.sigla)}</label>`).join('')}</div>
      <div data-modo="pessoas">${tfPessoasHTML('tc-pessoas', 'Quais pessoas', x.para_pessoas || [], { setores: true, so: TC.dados.pessoas })}</div></fieldset>
    ${d && d.anexos.length ? `<ul class="tf-arquivos">${d.anexos.map(a => `<li><span>${bico('paperclip')} ${esc(a.nome)}</span><button type="button" class="btn btn-sm btn-ghost" data-tc-tirar="${esc(a.id)}" aria-label="Tirar o arquivo ${esc(a.nome)}">${bico('trash')}</button></li>`).join('')}</ul>` : ''}${tfArquivosHTML('tc-arq', 'Anexar arquivo')}</div>`, 'Salvar e conferir', 620)
  const r = j.el, arq = r.querySelector('#tc-arq'), qual = () => r.querySelector('[name=tc-para]:checked').value
  const ver = () => r.querySelectorAll('[data-modo]').forEach(e => { e.hidden = e.dataset.modo !== qual() || 'um' in e.dataset })
  tfPessoasLigar(r); ver()
  r.querySelectorAll('[name=tc-para]').forEach(e => e.addEventListener('change', ver))
  arq.addEventListener('change', () => tfArquivosNomes(arq))
  r.addEventListener('click', async ev => { const b = ev.target.closest('[data-tc-tirar]'); if (b && await imtGravar(b, _tcRpc('comunicado_anexo_tirar', { p_anexo: b.dataset.tcTirar }), 'Arquivo tirado.')) b.closest('li').remove() })
  j.ok.addEventListener('click', async () => {
    let id = d ? d.id : null, falhas = []
    const ok = await imtGravar(j.ok, async () => {
      const l = await tfPreparar(arq), m = qual()
      const p = { titulo: r.querySelector('#tc-titulo').value, texto: r.querySelector('#tc-texto').value, todos: m === 'todos', setores: m === 'setores' ? [...r.querySelectorAll('.tc-setores input:checked')].map(c => c.value) : [], pessoas: m === 'pessoas' ? tfPessoasLer(r, 'tc-pessoas') : [], ...(corrige ? { retifica: corrige.id } : {}) }
      const x = await tfRpc('comunicado_salvar', { p_comunicado: id, p })
      if (!x.error) { id = x.data; falhas = await tfSubir(id, l, null, 'comunicado_anexar') }
      return x
    }, 'Rascunho salvo. Confira e envie.')
    if (falhas.length) toast(`O texto foi salvo, mas o arquivo não foi enviado: ${falhas.join('; ')}`, 'error')
    if (ok) { j.fechar(); TC.tela.filtrar({}); tcReler(id) }
  })
}
