// Painel de Tarefas — nova tarefa ou reunião, editar, prazo, subtarefa, arquivos e tipos. Depois de js/tarefas-tela.js.

// ── Escolher pessoas: uma lista suspensa e os nomes escolhidos embaixo ──
// `passa`: só quem eu posso encarregar (o banco confere). Quem já estava na tarefa continua, mesmo que hoje eu não pudesse pôr.
// `setores`: dá para chamar o setor inteiro de uma vez. `so`: só estas pessoas.
function tfPessoasHTML(id, rotulo, escolhidas, { passa, opcional, setores: porSetor, so } = {}) {
  const eu = TF.apoio.pessoas.find(p => p.id === TF.eu), l = TF.apoio.pessoas.filter(p => p !== eu && (!passa || p.passa) && (!so || so.includes(p.id))), setores = [...new Set(l.map(p => p.setor || 'Sem setor'))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  return `<div class="tf-pessoas" id="${id}" data-ids="${esc(JSON.stringify(escolhidas))}">${imtRot(id + '-sel', rotulo, opcional)}
    <select id="${id}-sel" class="form-control"><option value="">Escolher pessoa…</option>${eu && passa ? `<option value="${esc(eu.id)}">Eu mesmo</option>` : ''}${setores.map(s => `<optgroup label="${esc(s)}">${porSetor && s !== 'Sem setor' ? `<option value="setor:${esc(s)}">Todos de ${esc(s)}</option>` : ''}${l.filter(p => (p.setor || 'Sem setor') === s).map(p => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('')}</optgroup>`).join('')}</select>
    <ul class="tf-escolhidas"></ul></div>`
}
function tfPessoasLigar(raiz, nomes = []) {
  raiz.querySelectorAll('.tf-pessoas').forEach(cx => {
    const sel = cx.querySelector('select'), ul = cx.querySelector('ul'), nome = id => (TF.apoio.pessoas.find(p => p.id === id) || nomes.find(p => p.id === id) || { nome: 'Conta sem acesso' }).nome
    const ler = () => JSON.parse(cx.dataset.ids)
    const por = ids => {
      cx.dataset.ids = JSON.stringify(ids)
      ul.innerHTML = ids.map(id => `<li>${esc(nome(id))}<button type="button" data-tira="${esc(id)}" aria-label="Tirar ${esc(nome(id))}">${bico('x')}</button></li>`).join('')
      sel.querySelectorAll('option[value]').forEach(o => { o.disabled = !!o.value && ids.includes(o.value) })
    }
    sel.addEventListener('change', () => {
      const v = sel.value, ids = v.startsWith('setor:') ? [...sel.selectedOptions[0].parentElement.children].slice(1).map(o => o.value) : v ? [v] : []
      por([...new Set([...ler(), ...ids])]); sel.value = ''
    })
    ul.addEventListener('click', ev => { const b = ev.target.closest('[data-tira]'); if (b) { por(ler().filter(x => x !== b.dataset.tira)); sel.focus(); sel.dispatchEvent(new Event('input', { bubbles: true })) } })
    por(ler())
  })
}
const tfPessoasLer = (raiz, id) => JSON.parse(raiz.querySelector('#' + id).dataset.ids)

// ── Campos que cada tipo pede (tarefa_tipos.campos): o banco confere de novo ──
const tfTipo = codigo => TF.apoio.tipos.find(t => t.codigo === codigo) || { campos: [] }
function tfCampoTipo(c, v) {
  const id = 'tf-d-' + c.chave, fala = c.dica ? ` aria-describedby="${id}-dica"` : ''
  const campo = c.tipo === 'textarea' ? `<textarea id="${id}" class="form-control" rows="3" maxlength="4000"${fala}>${esc(v || '')}</textarea>`
    : c.tipo === 'select' ? `<select id="${id}" class="form-control"${fala}>${c.obrigatorio ? '' : '<option value=""></option>'}${c.opcoes.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`
    : `<input id="${id}" class="form-control${['date', 'time'].includes(c.tipo) ? ' tf-data' : ''}" type="${esc(c.tipo)}"${c.tipo === 'text' ? ' maxlength="200"' : c.tipo === 'url' ? ' maxlength="500" placeholder="https://"' : ''} value="${esc(v || '')}"${fala}>`
  return `<div data-campo="${esc(c.chave)}">${imtRot(id, esc(c.rotulo), !c.obrigatorio)}${campo}${c.dica ? `<p class="imt-nota" id="${id}-dica">${esc(c.dica)}</p>` : ''}</div>`
}
// Só os que estão à vista: o link de uma reunião que voltou a ser presencial não vai junto
const tfLerDados = r => Object.fromEntries([...r.querySelectorAll('[data-campo]:not([hidden])')].map(x => [x.dataset.campo, x.querySelector('input, select, textarea').value.trim()]).filter(([, v]) => v))

// ── Campos da tarefa e da reunião, iguais ao criar e ao editar ──────
// d = a que está sendo editada; x = de onde saem os valores (a própria, ou a atividade de origem de uma nova)
const _tfIds = l => (l || []).map(p => p.id)
const tfOrigem = x => x.origem ? `<p class="imt-nota imt-nota-1">Vai ficar ligada à ${esc(x.origem_codigo)}: ${esc(x.origem_titulo)}</p>` : ''
function tfExtras(d, x) {
  const op = (v, r, atual) => `<option value="${esc(v)}"${v === atual ? ' selected' : ''}>${esc(r)}</option>`
  return `${imtRot('tf-assunto-tipo', 'Assunto do Sigabio', true)}<select id="tf-assunto-tipo" class="form-control"><option value="">Nenhum</option>${Object.entries(TAR_ASSUNTO).map(([k, a]) => op(k, a.rotulo, x.assunto_tipo)).join('')}</select>
      <select id="tf-assunto" class="form-control tf-abaixo" aria-label="Qual" hidden></select><p class="imt-nota" id="tf-assunto-nota" role="status"></p>
      ${imtRot('tf-uc', 'Unidade de conservação', true)}<select id="tf-uc" class="form-control"><option value="">Nenhuma</option>${x.uc_id ? op(x.uc_id, x.uc, x.uc_id) : ''}</select>`
}
const tfRestrita = (d, oque) => !d || d.pode.restringir ? `<p class="imt-mt"><label class="imt-check"><input type="checkbox" id="tf-restrita"${d && d.restrita ? ' checked' : ''}> Restrita: só quem está ${oque} e o Super Admin veem</label></p>` : ''
function tfCampos(d, pre) {
  const novo = !d, x = d || pre || {}, tipos = TF.apoio.tipos.filter(t => t.codigo !== 'reuniao' && (t.ativo || x.tipo === t.codigo)), tipo = tipos.some(t => t.codigo === x.tipo) ? x.tipo : tipos[0].codigo
  const dica = TF.apoio.chefia ? '' : TF.apoio.tem_setor ? 'Aparecem você e os colegas do seu setor. Para outro setor, peça à chefia.' : 'Você ainda não tem setor no sistema, por isso só pode criar para si. O Super Admin define em Estrutura Organizacional.'
  const soEu = !TF.apoio.pessoas.some(p => p.passa && p.id !== TF.eu)
  return `${tfOrigem(x)}${imtRot('tf-titulo', 'O que é para fazer')}<input id="tf-titulo" class="form-control" maxlength="160" value="${esc(x.titulo || '')}">
    ${imtRot('tf-tipo', 'Tipo')}<select id="tf-tipo" class="form-control">${tipos.map(t => `<option value="${esc(t.codigo)}"${t.codigo === tipo ? ' selected' : ''}>${esc(t.nome)}</option>`).join('')}</select>
    <div id="tf-do-tipo">${tfTipo(tipo).campos.map(c => tfCampoTipo(c, (x.dados || {})[c.chave])).join('')}</div>
    ${tfPessoasHTML('tf-resp', 'Quem faz', d ? _tfIds(d.responsaveis) : soEu ? [TF.eu] : [], { passa: true })}${dica ? `<p class="imt-nota">${dica}</p>` : ''}
    ${novo ? `${imtRot('tf-prazo', 'Prazo', true)}<input id="tf-prazo" class="form-control tf-data" type="date" min="${imtDia()}">` : ''}
    ${imtRot('tf-descricao', 'Detalhes', true)}<textarea id="tf-descricao" class="form-control" rows="3" maxlength="4000">${esc(x.descricao || '')}</textarea>
    <p class="imt-mt"><label class="imt-check"><input type="checkbox" id="tf-urgente"${x.prioridade === 'urgente' ? ' checked' : ''}> É urgente</label></p>
    <details class="tf-mais"${novo ? '' : ' open'}><summary>${bico('chevron-right')}Unidade, assunto e quem acompanha</summary>
      ${tfExtras(d, x)}
      ${tfPessoasHTML('tf-obs', 'Quem só acompanha', d ? _tfIds(d.observadores) : [], { opcional: true })}
      ${novo ? `${imtRot('tf-itens', 'Subtarefas, uma por linha', true)}<textarea id="tf-itens" class="form-control" rows="3"></textarea>` : ''}
      ${tfRestrita(d, 'nela')}
    </details>`
}
function tfCamposReuniao(d, pre) {
  const x = d || pre || {}, v = x.dados || {}, c = Object.fromEntries(tfTipo('reuniao').campos.map(k => [k.chave, k])), um = (k, mais) => tfCampoTipo({ ...c[k], ...mais }, v[k])
  return `${tfOrigem(x)}${imtRot('tf-titulo', 'Assunto da reunião')}<input id="tf-titulo" class="form-control" maxlength="160" value="${esc(x.titulo || '')}">
    <div class="tf-linha">${um('dia')}${um('hora')}${um('ate')}</div>
    ${um('formato')}${um('local', { obrigatorio: true })}${um('link', { obrigatorio: true })}
    ${d ? `<div id="tf-porque" hidden>${imtRot('tf-motivo', 'Por que mudou de dia ou de hora')}<textarea id="tf-motivo" class="form-control" rows="2" maxlength="500"></textarea><p class="imt-nota">Todos são avisados e dizem de novo se vão.</p></div>` : ''}
    ${tfPessoasHTML('tf-obs', 'Quem participa, além de você', _tfIds(x.observadores), { setores: true })}<p class="imt-nota">De qualquer setor. Cada pessoa recebe o aviso no sino e diz se vai.</p>
    ${um('projeto')}${um('pauta')}
    <details class="tf-mais"${v.de_fora || x.uc_id || x.assunto_tipo ? ' open' : ''}><summary>${bico('chevron-right')}Convidados de fora, unidade e assunto</summary>
      ${um('de_fora')}${tfExtras(d, x)}${tfRestrita(d, 'nela')}
    </details>`
}
function tfCamposLigar(r, d, pre) {
  const x = d || pre || {}
  tfPessoasLigar(r, d ? [...d.responsaveis, ...d.observadores] : x.observadores || [])
  const doTipo = r.querySelector('#tf-tipo'), formato = r.querySelector('#tf-d-formato')
  if (doTipo) doTipo.addEventListener('change', () => { const cx = r.querySelector('#tf-do-tipo'), ja = { ...(x.dados || {}), ...tfLerDados(cx) }; cx.innerHTML = tfTipo(doTipo.value).campos.map(c => tfCampoTipo(c, ja[c.chave])).join('') })
  if (formato) {
    const ver = () => { r.querySelector('[data-campo=local]').hidden = formato.value === 'Pela internet'; r.querySelector('[data-campo=link]').hidden = formato.value === 'Presencial' }
    formato.addEventListener('change', ver); ver()
    r.querySelector('#tf-d-dia').min = imtDia()
    const porque = r.querySelector('#tf-porque')
    if (porque) r.querySelector('.tf-linha').addEventListener('input', () => { porque.hidden = !tfRemarcou(r, d) })
  }
  const tipo = r.querySelector('#tf-assunto-tipo'), qual = r.querySelector('#tf-assunto'), nota = r.querySelector('#tf-assunto-nota'), uc = r.querySelector('#tf-uc')
  let assuntos = []
  const carregar = async atual => {
    qual.hidden = true; nota.textContent = ''
    const t = tipo.value
    if (!t) { qual.innerHTML = ''; return }
    nota.textContent = 'Carregando…'
    const { data, error } = await tfRpc('tarefa_assuntos', { p_tipo: t })
    if (tipo.value !== t) return
    assuntos = data || []
    const falta = atual && !assuntos.some(a => a.id === atual)
    nota.textContent = error ? 'A lista não carregou: ' + error.message : assuntos.length || falta ? '' : 'Nada desse tipo no seu acesso.'
    qual.hidden = !assuntos.length && !falta
    qual.innerHTML = `<option value="">Escolher…</option>${falta ? `<option value="${esc(atual)}">Assunto fora do seu acesso</option>` : ''}${assuntos.map(a => `<option value="${esc(a.id)}">${esc(a.nome)}</option>`).join('')}`
    qual.value = atual || ''
  }
  tipo.addEventListener('change', () => carregar())
  qual.addEventListener('change', () => { const a = assuntos.find(y => y.id === qual.value); if (a && a.uc_id && !uc.value && uc.querySelector(`option[value="${a.uc_id}"]`)) uc.value = a.uc_id })
  if (x.assunto_id) carregar(x.assunto_id)
  db.from('unidades_conservacao').select('id,nome').eq('ativo', true).order('nome').then(({ data }) => {
    const v = uc.value
    uc.innerHTML = `<option value="">Nenhuma</option>${x.uc_id && !(data || []).some(u => u.id === x.uc_id) ? `<option value="${esc(x.uc_id)}">${esc(x.uc)}</option>` : ''}${(data || []).map(u => `<option value="${esc(u.id)}">${esc(u.nome)}</option>`).join('')}`
    uc.value = v
  })
}
const tfRemarcou = (r, d) => { const x = tfLerDados(r.querySelector('.tf-linha')); return x.dia !== d.dados.dia || x.hora !== d.dados.hora }
function tfLer(r) {
  const v = id => (r.querySelector('#' + id) || {}).value, restrita = r.querySelector('#tf-restrita'), tipo = v('tf-assunto-tipo'), qual = v('tf-assunto'), reuniao = !r.querySelector('#tf-tipo')
  if (tipo && !qual) { r.querySelector('.tf-mais').open = true; const c = r.querySelector('#tf-assunto'); if (!c.hidden) c.focus(); throw new Error('Escolha o assunto, ou deixe em "Nenhum".') }
  return { titulo: v('tf-titulo'), tipo: reuniao ? 'reuniao' : v('tf-tipo'), dados: tfLerDados(r), observadores: tfPessoasLer(r, 'tf-obs'), uc_id: v('tf-uc') || null, assunto_tipo: tipo || null, assunto_id: qual || null, ...(restrita ? { restrita: restrita.checked } : {}),
    ...(reuniao ? {} : { responsaveis: tfPessoasLer(r, 'tf-resp'), descricao: v('tf-descricao'), prioridade: r.querySelector('#tf-urgente').checked ? 'urgente' : 'normal' }) }
}

// Uma atividade que nasce de outra leva a unidade e o assunto; a reunião leva também as pessoas, e a próxima reunião, o lugar e a pauta.
function tfDaOrigem(d, reuniao) {
  const pessoas = [d.criador, ...d.responsaveis, ...d.observadores].filter((p, i, l) => p && p.id !== TF.eu && l.findIndex(q => q && q.id === p.id) === i), outra = reuniao && tarReuniao(d)
  return { origem: d.id, origem_codigo: d.codigo, origem_titulo: d.titulo, uc_id: d.uc_id, uc: d.uc, assunto_tipo: d.assunto_tipo, assunto_id: d.assunto_id, ...(reuniao ? { titulo: d.titulo, observadores: pessoas } : {}), ...(outra ? { dados: { ...d.dados, dia: '' } } : {}) }
}
function tfNova(reuniao, pre) {
  const j = imtJanela(reuniao ? 'Nova reunião' : 'Nova tarefa', `<div class="tf-form">${reuniao ? tfCamposReuniao(null, pre) : tfCampos(null, pre)}${tfArquivosHTML('tf-novo-arq', 'Anexar arquivo')}</div>`, reuniao ? 'Marcar reunião' : 'Criar tarefa', 560), arq = j.el.querySelector('#tf-novo-arq')
  tfCamposLigar(j.el, null, pre)
  arq.addEventListener('change', () => tfArquivosNomes(arq))
  j.ok.addEventListener('click', async () => {
    const r = j.el
    let id
    const criar = async () => {
      const p = { ...tfLer(r), ...(pre && pre.origem ? { origem: pre.origem } : {}), ...(reuniao ? {} : { prazo: r.querySelector('#tf-prazo').value || null, subtarefas: r.querySelector('#tf-itens').value.split('\n').map(x => x.trim()).filter(Boolean) }) }
      const x = await tfRpc('tarefa_criar', { p })
      id = x.data
      return { ...x, data: null }   // os arquivos entram na tarefa, não num comentário
    }
    if (await tfGravarCom(j.ok, () => id, arq, criar, reuniao ? 'Reunião marcada. Quem foi chamado recebeu o aviso.' : 'Tarefa criada.')) { j.fechar(); await tfIr('tarefas', 'lista'); TF.tela.filtrar({}); tfCarregar(id) }
  })
}
function tfEditar(d) {
  const reuniao = tarReuniao(d), j = TF.tela.formulario(reuniao ? 'Editar a reunião' : 'Editar a tarefa', `<div class="tf-form">${reuniao ? tfCamposReuniao(d) : tfCampos(d)}</div>`, 'Salvar')
  tfCamposLigar(j.el, d)
  j.ok.addEventListener('click', async () => {
    const motivo = reuniao && tfRemarcou(j.el, d) ? j.el.querySelector('#tf-motivo').value : null
    if (await imtGravar(j.ok, async () => tfRpc('tarefa_editar', { p_tarefa: d.id, p: tfLer(j.el), p_motivo: motivo, p_versao: d.versao }), 'Salvo.')) { j.fechar(); tfReler(d.id) }
  })
}
function tfMudarPrazo(d) {
  const j = TF.tela.formulario('Mudar o prazo', `${imtRot('tf-prazo', 'Novo prazo')}<input id="tf-prazo" class="form-control tf-data" type="date" min="${imtDia()}" value="${esc(d.prazo || '')}"><p class="imt-nota">Em branco, a tarefa fica sem prazo.</p>
    ${imtRot('tf-motivo', 'Por que mudou')}<textarea id="tf-motivo" class="form-control" rows="2" maxlength="500"></textarea>`, 'Salvar')
  j.ok.addEventListener('click', async () => {
    const prazo = j.el.querySelector('#tf-prazo').value || null
    if (prazo === d.prazo) { toast('O prazo é o mesmo de antes.', 'warning'); return }
    if (await imtGravar(j.ok, () => tfRpc('tarefa_editar', { p_tarefa: d.id, p: { prazo }, p_motivo: j.el.querySelector('#tf-motivo').value, p_versao: d.versao }), 'Prazo mudado.')) { j.fechar(); tfReler(d.id) }
  })
}
function tfMudarItem(d, i) {
  const r = i.responsavel, l = TF.apoio.pessoas.filter(p => p.passa || (r && p.id === r.id))
  const j = TF.tela.formulario('Mudar a subtarefa', `${imtRot('tf-i-texto', 'O que é')}<input id="tf-i-texto" class="form-control" maxlength="200" value="${esc(i.texto)}">
    ${imtRot('tf-i-resp', 'Quem faz esta parte', true)}<select id="tf-i-resp" class="form-control"><option value="">Quem faz a tarefa</option>${r && !l.some(p => p.id === r.id) ? `<option value="${esc(r.id)}" selected>${esc(r.nome)}</option>` : ''}${l.map(p => `<option value="${esc(p.id)}"${r && r.id === p.id ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>
    ${imtRot('tf-i-prazo', 'Prazo', true)}<input id="tf-i-prazo" class="form-control tf-data" type="date" value="${esc(i.prazo || '')}">
    <p class="imt-mt"><button type="button" class="btn btn-sm btn-secondary" id="tf-i-tirar">${bico('trash')} Tirar da lista</button></p>`, 'Salvar')
  const v = id => j.el.querySelector('#' + id).value
  j.ok.addEventListener('click', async () => { if (await imtGravar(j.ok, () => tfRpc('tarefa_item_salvar', { p_tarefa: d.id, p_item: i.id, p_texto: v('tf-i-texto'), p_responsavel: v('tf-i-resp') || null, p_prazo: v('tf-i-prazo') || null }), 'Salvo.')) { j.fechar(); tfReler(d.id) } })
  j.el.querySelector('#tf-i-tirar').addEventListener('click', async ev => { if (await imtGravar(ev.currentTarget, () => tfRpc('tarefa_item_marcar', { p_item: i.id, p_acao: 'tirar' }), 'Subtarefa tirada.')) { j.fechar(); tfReler(d.id) } })
}

// ── Arquivos ────────────────────────────────────────────────────────
const tfArquivosHTML = (id, rotulo) => `<div class="tf-anexar"><label class="btn btn-sm btn-secondary">${bico('paperclip')} ${rotulo || 'Anexar'}<input type="file" id="${id}" class="imt-so-leitor" multiple accept="${Object.keys(TAR_ARQUIVOS).map(e => '.' + e).join(',')}"></label><span class="imt-meta" role="status"></span></div>`
const tfArquivosNomes = campo => { campo.closest('.tf-anexar').querySelector('[role=status]').textContent = [...campo.files].map(f => f.name).join(', ') }

// Confere tudo ANTES de gravar: comentário salvo com arquivo recusado confunde. Foto sai menor; o resto vai como está.
async function tfPreparar(campo) {
  const l = []
  for (const f of campo ? campo.files : []) {
    const ext = tarExt(f.name), foto = /^image\//.test(TAR_ARQUIVOS[ext] || '')
    if (!TAR_ARQUIVOS[ext]) throw new Error(`"${f.name}" não é um tipo aceito. Use PDF, foto, Word, Excel, PowerPoint, KML ou ZIP.`)
    const corpo = foto ? await otimizarFoto(f) : f
    if (corpo.size > TAR_MB * 1048576) throw new Error(`"${f.name}" passa de ${TAR_MB} MB.`)
    if (!corpo.size) throw new Error(`"${f.name}" está vazio.`)
    l.push({ nome: f.name, corpo, ext: foto ? fotoExtDoTipo(corpo, ext) : ext, tipo: foto ? corpo.type || TAR_ARQUIVOS[ext] : TAR_ARQUIVOS[ext] })
  }
  return l
}
// `anexar`: a função que liga o arquivo (a tarefa ou o comunicado, que é a primeira pasta do caminho)
async function tfSubir(tarefa, l, comentario, anexar = 'tarefa_anexar') {
  const falhas = []
  for (const a of l) {
    const caminho = `${tarefa}/${crypto.randomUUID()}.${a.ext}`
    let { error } = await db.storage.from('tarefas-anexos').upload(caminho, a.corpo, { contentType: a.tipo, upsert: false })
    if (!error) ({ error } = await tfRpc(anexar, anexar === 'tarefa_anexar' ? { p_tarefa: tarefa, p_caminho: caminho, p_nome: a.nome, p_comentario: comentario || null } : { p_comunicado: tarefa, p_caminho: caminho, p_nome: a.nome }))
    if (error) falhas.push(`${a.nome} (${error.message})`)
  }
  return falhas
}
// Grava e depois sobe os arquivos, ligados ao comentário que a gravação devolveu. `tarefa` pode ser função: na nova, o id só existe depois.
async function tfGravarCom(botao, tarefa, campo, gravar, certo) {
  let falhas = []
  const ok = await imtGravar(botao, async () => {
    const l = await tfPreparar(campo), r = await gravar()
    if (!r.error && l.length) falhas = await tfSubir(typeof tarefa === 'function' ? tarefa() : tarefa, l, r.data)
    return r
  }, certo)
  if (falhas.length) toast(`O texto foi salvo, mas o arquivo não foi enviado: ${falhas.join('; ')}`, 'error')
  return ok
}
async function tfAnexarSolto(d, campo) {
  const volta = btnEspera(campo.closest('label'))
  try {
    const falhas = await tfSubir(d.id, await tfPreparar(campo))
    if (falhas.length) throw new Error(falhas.join('; '))
    toast('Arquivo anexado.', 'success')
  } catch (e) { toast('Não foi enviado: ' + e.message, 'error') } finally { volta() }
  tfReler(d.id, '#tf-arq')
}
async function tfAbrirArquivo(caminho, b) {
  const volta = btnEspera(b), aba = window.open('', '_blank')   // antes do await: depois dele o navegador bloqueia a aba nova
  const { data, error } = await db.storage.from('tarefas-anexos').createSignedUrl(caminho, 300)
  volta()
  if (error || !data) { if (aba) aba.close(); toast('Não foi possível abrir o arquivo.', 'error'); return }
  if (aba) { aba.opener = null; aba.location.replace(data.signedUrl) } else location.assign(data.signedUrl)
}
async function tfTirarArquivo(d, id, b) {
  const x = d.anexos.find(a => a.id === id)
  if (!(await sigucConfirmar({ titulo: 'Tirar este arquivo?', texto: `"${x.nome}" sai da tarefa e ninguém mais abre.`, ok: 'Tirar', cancelar: 'Voltar', perigo: true }))) return
  if (await imtGravar(b, () => tfRpc('tarefa_anexo_tirar', { p_anexo: id }), 'Arquivo tirado.')) tfReler(d.id)
}

// ── Tipos (Super Admin) ─────────────────────────────────────────────
function tfTipos() {
  const tipos = TF.apoio.tipos.filter(t => t.codigo !== 'reuniao')   // reunião tem formulário próprio e não sai de uso
  const linha = (t, i) => `<li><input class="form-control" data-i="${i}" maxlength="40" value="${esc(t ? t.nome : '')}" aria-label="${t ? 'Nome do tipo' : 'Novo tipo'}"${t ? '' : ' placeholder="Novo tipo"'}>${t ? `<label class="imt-check"><input type="checkbox" data-uso="${i}"${t.ativo ? ' checked' : ''}> Em uso</label>` : ''}</li>`
  const j = imtJanela('Tipos de tarefa', `<p class="imt-nota imt-nota-1">Tipo fora de uso continua nas tarefas antigas e some das novas.</p><ul class="tf-tipos">${tipos.map(linha).join('')}${linha(null, 'novo')}</ul>`, 'Salvar', 460)
  j.ok.addEventListener('click', async () => {
    const nome = i => j.el.querySelector(`[data-i="${i}"]`).value.trim(), mudou = tipos.map((t, i) => ({ codigo: t.codigo, nome: nome(i), ativo: j.el.querySelector(`[data-uso="${i}"]`).checked, antes: t })).filter(t => t.nome !== t.antes.nome || t.ativo !== t.antes.ativo)
    if (nome('novo')) mudou.push({ codigo: null, nome: nome('novo'), ativo: true })
    if (!mudou.length) { j.fechar(); return }
    const ok = await imtGravar(j.ok, async () => { for (const t of mudou) { const r = await tfRpc('tarefa_tipo_salvar', { p_codigo: t.codigo, p_nome: t.nome, p_ativo: t.ativo }); if (r.error) return r } return {} }, 'Tipos salvos.')
    const a = await tfRpc('tarefa_apoio')   // mesmo com erro no meio, uma parte pode ter sido salva
    if (a.data) TF.apoio = a.data
    if (ok) j.fechar()
  })
}
