// Pedir uma pesquisa (pages/pesquisa-publica.html). Rascunho no próprio computador, por conta: texto e equipe; arquivos não.
// O rascunho tem CPF de outras pessoas: sai ao enviar, ao sair da conta (js/portal.js) ou depois de 60 dias.
// Envio que cai no meio: o rascunho guarda o pedido já registrado e continua o MESMO, sem abrir outro.
const PARTES = { regras: 'Regras', projeto: 'Projeto', equipe: 'Equipe', documentos: 'Documentos', conferir: 'Conferir e enviar' }
const ORDEM = Object.keys(PARTES)
const TEXTOS = ['titulo', 'resumo', 'uc', 'tipo', 'inicio', 'fim', 'area', 'sisbio', 'sisgen'], MARCAS = ['coleta', 'humanos', 'animais', 'imagem', 'particular', 'comercial']
const DO_CADASTRO = ['rg', 'telefone', 'instituicao', 'titulacao', 'area_formacao']
// Documentos do art. 6º da IN SEMAPI nº 1/2021. `se` = opção marcada no projeto que pede o documento.
const DOCS_PEDIDO = [
  { tipo: 'oficio', nome: 'Ofício', dica: 'Pede a anuência e diz se precisa de apoio da SEMA.' },
  { tipo: 'formulario', nome: 'Formulário de solicitação assinado', dica: 'Um por participante. Junte todos num só PDF.' },
  { tipo: 'proposta', nome: 'Projeto de pesquisa' },
  { tipo: 'sisbio', nome: 'Licença SISBIO', dica: 'Com o nome de quem vai coletar.', se: 'coleta' },
  { tipo: 'conep', nome: 'Comitê de ética (pessoas)', dica: 'Parecer do CEP ou da CONEP.', se: 'humanos' },
  { tipo: 'comite_etica', nome: 'Comitê de ética (animais)', se: 'animais' },
  { tipo: 'uso_imagem', nome: 'Autorização de uso de imagem', se: 'imagem' },
  { tipo: 'autorizacao_morador', nome: 'Consentimento do morador ou proprietário', se: 'particular' },
]
const marcado = id => $('p-' + id).checked
const docsPedidos = () => DOCS_PEDIDO.filter(d => !d.se || marcado(d.se))
const _arquivos = {}
let _conta, _parte = 'regras', _ate = 0, _equipe = [], _enviado = { pedido: null, equipe: false, docs: [] }, _ucNome = {}, _chave = '', _relogio, _fim = false

ptIniciar(async () => {
  _conta = await ptExigirConta('?next=pesquisa'); if (!_conta) return
  _chave = ptRascunhoChave(_conta.user_id)
  $('p-tipo').innerHTML = ptOpcoes(PSQ_TIPOS); $('f-titulacao').innerHTML = $('m-titulacao').innerHTML = ptOpcoes(PT_TITULACAO); $('f-area_formacao').innerHTML = ptOpcoes(PT_AREA); $('m-funcao').innerHTML = ptOpcoes(PSQ_FUNCOES)
  $('m-inst').value = _conta.instituicao || ''
  const { data, error } = await db.from('unidades_conservacao').select('id,nome').eq('esfera', 'estadual').in('status', ['regularizada', 'em_regularizacao', 'criada']).order('nome')
  if (error) throw error
  _ucNome = Object.fromEntries((data || []).map(u => [u.id, u.nome]))
  $('p-uc').innerHTML = '<option value="">Escolha</option>' + (data || []).map(u => `<option value="${esc(u.id)}">${esc(u.nome)}</option>`).join('')
  faltaCadastro(); retomar(); condicionais(); equipeHTML(); mostrar(_parte)
  $('loading').hidden = true; $('conteudo').hidden = false
})

// ── Rascunho ──
function guardar() {
  clearTimeout(_relogio)
  if (!_chave || _fim || window.ptSaindo) return
  const campos = Object.fromEntries([...TEXTOS.map(c => [c, $('p-' + c).value]), ...MARCAS.map(c => [c, marcado(c)])])
  if (!$('in-aceito').checked && !_equipe.length && !campos.titulo && !campos.resumo) return
  try {
    localStorage.setItem(_chave, JSON.stringify({ v: 1, em: Date.now(), parte: _parte, ate: _ate, aceito: $('in-aceito').checked, campos, equipe: _equipe, enviado: _enviado }))
    $('rascunho').textContent = 'Rascunho salvo às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  } catch (_) { $('rascunho').textContent = 'Este navegador não guarda o rascunho' }
}
function retomar() {
  let r = null
  try { r = JSON.parse(localStorage.getItem(_chave)) } catch (_) { /* sem rascunho */ }
  if (!r || r.v !== 1) return
  if (Date.now() - r.em > 60 * 864e5 && !r.enviado?.pedido) return localStorage.removeItem(_chave)
  for (const c of TEXTOS) $('p-' + c).value = r.campos[c] ?? ''
  for (const c of MARCAS) $('p-' + c).checked = !!r.campos[c]
  $('in-aceito').checked = !!r.aceito; _equipe = r.equipe || []; _enviado = { ..._enviado, ...r.enviado }; _ate = r.ate || 0
  _parte = _enviado.pedido ? 'documentos' : ORDEM.includes(r.parte) ? r.parte : 'regras'
  if (_parte === 'conferir') _parte = 'documentos'       // os arquivos precisam ser escolhidos de novo
  _ate = Math.min(_ate, ORDEM.indexOf('documentos'))
  $('retomado-txt').textContent = _enviado.pedido ? `O pedido ${_enviado.pedido.numero_processo} já foi registrado, mas faltou enviar documentos. Escolha os que faltam e envie.` : `Continuamos o pedido que você começou em ${new Date(r.em).toLocaleDateString('pt-BR')}.`
  $('btn-zerar').hidden = !!_enviado.pedido; $('retomado').hidden = false
}
$('btn-zerar').addEventListener('click', ev => {
  if (ev.target.dataset.certeza !== '1') { ev.target.dataset.certeza = '1'; ev.target.textContent = 'Apagar o rascunho?'; return }
  _fim = true; localStorage.removeItem(_chave); location.reload()
})
$('partes').addEventListener('input', () => { clearTimeout(_relogio); _relogio = setTimeout(guardar, 500) })
addEventListener('pagehide', guardar)
addEventListener('beforeunload', ev => { if (!_fim && Object.keys(_arquivos).length) ev.preventDefault() })   // arquivo escolhido não fica no rascunho

// ── Partes ──
function mostrar(parte) {
  _parte = parte; const i = ORDEM.indexOf(parte); _ate = Math.max(_ate, i)
  document.querySelectorAll('[data-parte]').forEach(s => { s.hidden = s.dataset.parte !== parte })
  $('etapas').innerHTML = ORDEM.map((k, n) => `<li><button type="button" data-ir="${k}" class="${n < i ? 'feita' : ''}"${k === parte ? ' aria-current="step"' : ''}${n > _ate || (_enviado.pedido && n < 3) ? ' disabled' : ''}>${PARTES[k]}</button></li>`).join('')
  $('btn-voltar').hidden = !i || (_enviado.pedido && i <= 3)
  $('btn-seguir').textContent = parte === 'conferir' ? 'Enviar o pedido' : 'Continuar'
  ptCaixa('erro-parte', '')
  if (parte === 'documentos') docsHTML()
  if (parte === 'conferir') resumoHTML()
}
async function ir(parte) {
  // para a frente, cada parte é conferida; para trás, nunca
  if (ORDEM.indexOf(parte) > ORDEM.indexOf(_parte)) for (const k of ORDEM.slice(ORDEM.indexOf(_parte), ORDEM.indexOf(parte))) { if (k !== _parte) mostrar(k); if (!await confere(k)) return }
  mostrar(parte); guardar(); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
document.addEventListener('click', ev => { const b = ev.target.closest('[data-ir]'); if (b && !b.disabled) ir(b.dataset.ir) })
$('btn-voltar').addEventListener('click', () => ir(ORDEM[ORDEM.indexOf(_parte) - 1]))
$('btn-seguir').addEventListener('click', () => _parte === 'conferir' ? enviar() : ir(ORDEM[ORDEM.indexOf(_parte) + 1]))

async function confere(k) {
  const val = c => $('p-' + c).value.trim(), erro = t => { ptCaixa('erro-parte', t); return false }
  ptCaixa('erro-parte', '')
  if (k === 'regras') return $('in-aceito').checked || erro('Marque que você leu e concorda com a norma.')
  if (k === 'projeto') {
    const cad = DO_CADASTRO.filter(c => !$('f-' + c).closest('.pt-campo').hidden && !$('falta-cadastro').hidden)
    if (!ptErros([...cad.map(c => !$('f-' + c).value.trim() && ['f-' + c, 'Preencha este dado.']),
      val('titulo').length < 10 && ['p-titulo', 'Escreva o título completo.'], val('resumo').length < 100 && ['p-resumo', `O resumo precisa de pelo menos 100 letras. Tem ${val('resumo').length}.`],
      !val('uc') && ['p-uc', 'Escolha a UC.'], !val('tipo') && ['p-tipo', 'Escolha o tipo.'], !val('inicio') && ['p-inicio', 'Escolha a data.'],
      !val('fim') ? ['p-fim', 'Escolha a data.'] : val('inicio') && val('fim') < val('inicio') && ['p-fim', 'O fim é antes do início.'], marcado('coleta') && !val('sisbio') && ['p-sisbio', 'Escreva o número da licença.']])) return false
    return !cad.length || salvarCadastro(cad)
  }
  if (k === 'equipe' && !$('form-pessoa').hidden && $('m-nome').value.trim()) return erro('Falta concluir a pessoa que você estava incluindo: ponha na equipe ou cancele.')
  if (k === 'documentos') { const f = docsPedidos().find(d => !_arquivos[d.tipo] && !_enviado.docs.includes(d.tipo)); return !f || erro('Falta escolher: ' + f.nome + '.') }
  return true
}

// ── Projeto ──
// Dados da pessoa vêm do cadastro. O que faltar é pedido aqui e volta para o cadastro.
function faltaCadastro() {
  const f = DO_CADASTRO.filter(c => !String(_conta[c] || '').trim())
  DO_CADASTRO.forEach(c => { $('f-' + c).closest('.pt-campo').hidden = !f.includes(c) }); $('falta-cadastro').hidden = !f.length
}
async function salvarCadastro(cols) {
  const novo = Object.fromEntries(cols.map(c => [c, $('f-' + c).value.trim()])), { error } = await db.from('pesquisadores').update(novo).eq('id', _conta.id)
  if (error) { ptCaixa('erro-parte', 'Não foi possível guardar os dados do cadastro. Tente de novo.'); return false }
  Object.assign(_conta, novo); faltaCadastro(); return true
}
function condicionais() {
  $('sisbio-row').hidden = !marcado('coleta')
  const n = psqDias($('p-inicio').value), min = new Date(); min.setDate(min.getDate() + 60)
  ptCaixa('aviso-60', n !== null && n < 60 ? `A norma pede 60 dias de antecedência. O início seria a partir de ${min.toLocaleDateString('pt-BR')}.` : '')
}
document.addEventListener('change', ev => { if (ev.target.matches('[data-cond], #p-inicio')) condicionais() })

// ── Equipe ──
function equipeHTML() {
  $('lista-equipe').innerHTML = _equipe.map((m, i) => `<li><div><b>${esc(m.nome_completo)}</b><small>${esc([PSQ_FUNCOES[m.funcao], m.instituicao, m.email].filter(Boolean).join(' · '))}</small></div><button type="button" class="btn btn-secondary" data-tirar="${i}" aria-label="Tirar ${esc(m.nome_completo)}">Tirar</button></li>`).join('')
}
const pessoa = sim => { $('form-pessoa').hidden = !sim; $('btn-pessoa').hidden = sim; if (sim) $('m-nome').focus(); else { ptErros([]); $('form-pessoa').reset(); $('m-inst').value = _conta.instituicao || '' } }
$('btn-pessoa').addEventListener('click', () => pessoa(true))
$('btn-pessoa-nao').addEventListener('click', () => pessoa(false))
$('lista-equipe').addEventListener('click', ev => { const b = ev.target.closest('[data-tirar]'); if (b) { _equipe.splice(+b.dataset.tirar, 1); equipeHTML(); guardar() } })
$('form-pessoa').addEventListener('submit', ev => {
  ev.preventDefault()
  const v = c => $('m-' + c).value.trim(), num = x => String(x || '').replace(/\D/g, '')
  if (!ptErros([!v('nome') && ['m-nome', 'Escreva o nome.'], !validarCPF(v('cpf')) ? ['m-cpf', 'Este CPF não existe. Confira os números.'] : [..._equipe, _conta].some(m => num(m.cpf) === num(v('cpf'))) && ['m-cpf', 'Esta pessoa já está no pedido.'],
    !v('funcao') && ['m-funcao', 'Escolha a função.'], !ptEmailOk(v('email')) && ['m-email', 'Escreva um e-mail válido.'], !v('inst') && ['m-inst', 'Escreva a instituição.']])) return
  _equipe.push({ nome_completo: v('nome'), cpf: v('cpf'), rg: v('rg'), data_nascimento: v('nascimento'), email: v('email'), telefone: v('telefone'), instituicao: v('inst'), funcao: v('funcao'), titulacao: v('titulacao'), lattes: v('lattes') })
  equipeHTML(); pessoa(false); $('btn-pessoa').focus(); ptCaixa('erro-parte', ''); guardar()
})

// ── Documentos ──
function docsHTML() {
  $('docs-pedidos').innerHTML = docsPedidos().map(({ tipo, nome, dica }) => {
    const a = _arquivos[tipo], foi = _enviado.docs.includes(tipo)
    return `<div class="pt-arquivo" data-doc="${tipo}"><div><b>${nome}</b><small class="${a || foi ? 'tem' : ''}">${foi ? 'Já enviado' : a ? `${esc(a.name)}, ${psqTam(a.size)}` : dica || 'Falta escolher'}</small></div>${foi ? '' : `<label class="btn btn-secondary">${a ? 'Trocar' : 'Escolher arquivo'}<input type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" aria-label="${nome}"></label>`}</div>`
  }).join('')
}
function escolher(tipo, f) {
  if (!f || _enviado.docs.includes(tipo)) return
  if (!f.size || f.size > PSQ_TAM_MAX) return ptCaixa('erro-parte', f.size ? 'O arquivo passa de 20 MB. Reduza e escolha de novo.' : 'Este arquivo está vazio.')
  _arquivos[tipo] = f; ptCaixa('erro-parte', ''); docsHTML(); document.querySelector(`[data-doc="${tipo}"] input`)?.focus()
}
$('docs-pedidos').addEventListener('change', ev => escolher(ev.target.closest('[data-doc]').dataset.doc, ev.target.files[0]))
for (const t of ['dragover', 'dragleave', 'drop']) $('docs-pedidos').addEventListener(t, ev => {
  const l = ev.target.closest('[data-doc]'); if (!l) return
  ev.preventDefault(); l.classList.toggle('sobre', t === 'dragover'); if (t === 'drop') escolher(l.dataset.doc, ev.dataTransfer.files[0])
})

// ── Conferir e enviar ──
function resumoHTML() {
  const val = c => $('p-' + c).value.trim(), bloco = (tit, ir, linhas) => `<div class="pt-entre pt-sec"><h2>${tit}</h2>${_enviado.pedido && ir !== 'documentos' ? '' : ir ? `<button type="button" class="pt-link" data-ir="${ir}">Mudar</button>` : '<a href="perfil-pesquisador.html">Mudar</a>'}</div><dl class="pt-resumo">${linhas.filter(x => x[1]).map(([r, v]) => `<dt>${r}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
  const rot = id => document.querySelector(`#p-${id} + span`).firstChild.textContent
  $('resumo').innerHTML = bloco('Projeto', 'projeto', [['Título', val('titulo')], ['Resumo', val('resumo')], ['UC', _ucNome[val('uc')]], ['Tipo', PSQ_TIPOS[val('tipo')]], ['Período', `${psqData(val('inicio'))} a ${psqData(val('fim'))}`], ['Área', val('area') && val('area').replace('.', ',') + ' ha'],
      ['Envolve', MARCAS.filter(marcado).map(rot).join('\n')], ['SISBIO', marcado('coleta') && val('sisbio')], ['SISGEN', marcado('coleta') && val('sisgen')]])
    + bloco('Responsável', '', [['Nome', _conta.nome_completo], ['Instituição', _conta.instituicao], ['Titulação', PT_TITULACAO[_conta.titulacao] || _conta.titulacao], ['Contato', [_conta.email, _conta.telefone].filter(Boolean).join('\n')]])
    + bloco('Equipe', 'equipe', [['Pessoas', _equipe.map(m => `${m.nome_completo}, ${PSQ_FUNCOES[m.funcao] || m.funcao}`).join('\n') || 'Só o responsável']])
    + bloco('Documentos', 'documentos', docsPedidos().map(d => [d.nome, _enviado.docs.includes(d.tipo) ? 'Já enviado' : _arquivos[d.tipo]?.name]))
}
async function enviar() {
  const falta = docsPedidos().find(d => !_arquivos[d.tipo] && !_enviado.docs.includes(d.tipo))
  if (falta) return ptCaixa('erro-parte', 'Falta escolher: ' + falta.nome + '.')
  const b = $('btn-seguir'), volta = ptEspera(b, 'Enviando…'); $('btn-voltar').disabled = true; ptCaixa('erro-parte', '')
  try {
    const val = c => $('p-' + c).value.trim()
    if (!_enviado.pedido) {
      const { data, error } = await db.rpc('pesq_submeter', { p: {
        ...Object.fromEntries(['titulo', 'resumo', 'tipo', 'inicio', 'fim'].map(c => [c, val(c)])), sisbio: marcado('coleta') ? val('sisbio') : '', sisgen: marcado('coleta') ? val('sisgen') : '', uc_id: val('uc'), area_ha: parseFloat(val('area')) || null,
        coleta: marcado('coleta'), humanos: marcado('humanos'), animais: marcado('animais'), imagem: marcado('imagem'), area_particular: marcado('particular'), comercial: marcado('comercial') } })
      if (error) throw error
      _enviado.pedido = data; guardar()
    }
    if (_equipe.length && !_enviado.equipe) {
      const { error } = await db.rpc('inserir_equipe_pesquisa_publica', { p_token: _enviado.pedido.token_publico, p_membros: _equipe })
      if (error) throw error
      _enviado.equipe = true; guardar()
    }
    const docs = docsPedidos()
    for (const [i, { tipo }] of docs.entries()) {
      if (_enviado.docs.includes(tipo)) continue
      b.textContent = `Enviando ${i + 1} de ${docs.length}…`
      await psqEnviarDoc(db, _enviado.pedido.id, tipo, _arquivos[tipo]); _enviado.docs.push(tipo); guardar()
    }
    _fim = true; localStorage.removeItem(_chave)
    $('conteudo').hidden = true; $('passo-sucesso').hidden = false; scrollTo(0, 0)
    $('sucesso-codigo').textContent = _enviado.pedido.numero_processo
    $('link-status').href = 'pesquisa-status.html?token=' + encodeURIComponent(_enviado.pedido.token_publico)
  } catch (e) {
    volta(); $('btn-voltar').disabled = false
    if (_enviado.pedido) mostrar('conferir')     // projeto e equipe já foram: só documentos podem mudar
    ptCaixa('erro-parte', psqMsg(e) + (_enviado.pedido ? ' O que já foi não se perde: toque em Enviar de novo.' : ''))
  }
}
