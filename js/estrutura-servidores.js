// Estrutura Organizacional › Servidores sem conta: quem trabalha na Secretaria e não entra no Sigabio. Só para o organograma: não dá acesso a nada.
// Cadastro um a um, por planilha e fotos em lote. Prefixo srv. Tudo por função do banco (migration 468); as regras são de lá, aqui só se confere antes.

// ── Regras puras ────────────────────────────────────────────────────
const _srvChave = t => imtNorm(t).replace(/\s+/g, ' ').trim()
const _srvLimpa = t => imtNorm(t).replace(/[^a-z0-9]+/g, ' ').trim()
const _srvMiudas = ['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o', 'para', 'com']
const _srvSiglas = ['ti', 'rh', 'uc', 'ucs', 'sig', 'dima', 'daf', 'ceo']
// "MARIA DA SILVA" → "Maria da Silva". Nome já escrito com maiúsculas e minúsculas fica como veio.
function srvNome(t) {
  const s = String(t ?? '').replace(/\s+/g, ' ').trim()
  if (s !== s.toUpperCase() && s !== s.toLowerCase()) return s
  return s.toLowerCase().split(' ').map((p, i) => i && _srvMiudas.includes(p) ? p : _srvSiglas.includes(p) ? p.toUpperCase() : p.replace(/(^|[-'’(/])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())).join(' ')
}

// O título da coluna diz o que ela é. A ordem importa: "Cargo de chefia" é chefia, "Nome do setor" é setor.
const SRV_COLUNAS = [
  ['setor', /setor|lota(ç|c)|unidade|divisao|departamento|local de trabalho/],
  ['nome', /^nome|^servidor|^colaborador|^funcionari|^pessoa/],
  ['chefia', /chefia|chefe/],
  ['funcao', /func|cargo|ocupac/],
]
function srvTitulos(linha) {
  const r = {}
  linha.forEach((c, i) => { const t = _srvLimpa(c), k = t && t.length < 40 && SRV_COLUNAS.find(([k, x]) => r[k] === undefined && x.test(t)); if (k) r[k[0]] = i })
  return r.nome !== undefined && r.setor !== undefined ? r : null
}
const _srvSim = v => /^(s|sim|x|1|true|verdadeiro|chefe|chefia|titular)$/.test(_srvLimpa(v))
// abas: [[linhas]] (cada linha, uma lista de células). Usa a primeira aba que tem título de nome e de setor.
function srvLer(abas) {
  for (const linhas of abas) {
    const i = linhas.slice(0, 25).findIndex(l => srvTitulos(l))
    if (i < 0) continue
    const t = srvTitulos(linhas[i]), v = (l, k) => t[k] === undefined ? '' : String(l[t[k]] ?? '').replace(/\s+/g, ' ').trim()
    const pessoas = linhas.slice(i + 1).map((l, n) => ({ linha: i + n + 2, nome: srvNome(v(l, 'nome')), funcao: srvNome(v(l, 'funcao')), setor: v(l, 'setor'), chefia: _srvSim(v(l, 'chefia')) }))
    return { pessoas: pessoas.filter(p => p.nome.length > 2), temFuncao: t.funcao !== undefined, temChefia: t.chefia !== undefined }
  }
  return null
}
// Texto CSV → linhas. Aceita ; ou , ou tabulação, aspas e quebra de linha dentro das aspas.
function srvCsv(texto) {
  const s = texto.replace(/^\uFEFF/, ''), l1 = s.split(/\r?\n/)[0] || '', sep = [';', '\t', ','].sort((a, b) => l1.split(b).length - l1.split(a).length)[0], linhas = [[]]
  let c = '', aspas = false
  for (let i = 0; i < s.length; i++) {
    const x = s[i]
    if (aspas) { if (x !== '"') c += x; else if (s[i + 1] === '"') { c += x; i++ } else aspas = false }
    else if (x === '"' && !c) aspas = true
    else if (x === sep) { linhas[linhas.length - 1].push(c); c = '' }
    else if (x === '\n') { linhas[linhas.length - 1].push(c.replace(/\r$/, '')); c = ''; linhas.push([]) }
    else c += x
  }
  linhas[linhas.length - 1].push(c)
  return linhas.filter(l => l.some(x => x.trim()))
}
// Sigla, nome ou nome antigo, sozinhos ou juntos ("DAF - Diretoria de…"). Na dúvida, não adivinha: devolve null e a tela pergunta.
function srvSetor(texto, setores) {
  const vale = setores.filter(s => s.ativo && s.tipo !== 'colegiado'), partes = [texto, ...String(texto).split(/\s[-–—]\s|[/()|]/)].map(_srvLimpa).filter(Boolean)
  for (const de of [s => [s.sigla, s.nome], s => s.anteriores || []]) for (const p of partes) {
    const l = vale.filter(s => de(s).some(x => _srvLimpa(x) === p))
    if (l.length === 1) return l[0].id
  }
  return null
}
// O que vai acontecer com cada linha. contas: [{ nome, setor }] de quem já entra no Sigabio; mapa: o que a pessoa respondeu para os setores não reconhecidos.
const SRV_VAI = {
  sem_setor: ['Falta dizer o setor', 'erro'], repetida: ['Repetida na planilha: fica fora', 'neutro'], conta: ['Já aparece, tem conta: fica fora', 'neutro'],
  novo: ['Entra', 'feito'], muda: ['Atualiza', 'info'], igual: ['Já está assim', 'neutro'],
}
function srvConferir(pessoas, { setores, servidores, contas, chefias = {} }, mapa = {}, temFuncao = true, temChefia = true) {
  const vistas = new Set(), chefe = {}, conta = new Map(contas.map(c => [_srvChave(c.nome), c])), sigla = id => (setores.find(s => s.id === id) || {}).sigla || '—'
  const porNome = new Map(); servidores.filter(s => s.ativo).forEach(s => { const k = _srvChave(s.nome); porNome.set(k, [...(porNome.get(k) || []), s]) })
  return pessoas.map(p => {
    const k = _srvChave(p.nome), setor = srvSetor(p.setor, setores) || mapa[_srvLimpa(p.setor)] || null, r = { ...p, unidade_id: setor }
    const c = conta.get(k)
    if (c && c.setor) return { ...r, vai: 'conta' }
    if (vistas.has(k + setor)) return { ...r, vai: 'repetida' }
    if (!setor) return { ...r, vai: 'sem_setor' }
    vistas.add(k + setor)
    const iguais = porNome.get(k) || [], s = iguais.find(x => x.unidade_id === setor) || (iguais.length === 1 ? iguais[0] : null)
    if (s) r.id = s.id
    if (!temFuncao || (s && !p.funcao)) r.funcao = s ? s.funcao : ''
    if (!temChefia) r.chefia = !!(s && s.chefia && s.unidade_id === setor)
    const outra = chefias[setor] || (servidores.find(x => x.ativo && x.chefia && x.unidade_id === setor && x.id !== r.id && !pessoas.some(q => temChefia && !q.chefia && _srvChave(q.nome) === _srvChave(x.nome))) || {}).nome || chefe[setor]
    // um setor, uma chefia: a pessoa entra, sem a marca
    const semMarca = r.chefia && outra ? `sem a chefia: já é ${outra}` : ''
    if (semMarca) r.chefia = false
    if (r.chefia) chefe[setor] = p.nome
    if (!s) return { ...r, vai: 'novo', nota: [c ? 'tem conta sem setor: depois, confirme a ligação' : '', semMarca].filter(Boolean).join('; ') }
    const nota = [s.unidade_id !== setor ? `sai de ${sigla(s.unidade_id)}` : '', (s.funcao || '') !== (r.funcao || '') ? 'função' : '', s.chefia !== r.chefia ? (r.chefia ? 'passa a chefiar' : 'deixa de chefiar') : '', s.nome !== p.nome ? 'nome' : ''].filter(Boolean).join(', ')
    return { ...r, vai: nota ? 'muda' : 'igual', nota: [nota, semMarca].filter(Boolean).join('; ') }
  })
}
// Arquivo "Maria Silva - DAF.jpg" → a pessoa. Exige dois nomes iguais, com o primeiro, e uma pessoa só: foto trocada é pior que foto sem dono.
const _srvFora = ['foto', 'fotos', 'img', 'image', 'imagem', 'sema', 'perfil', 'copia', 'cópia', 'whatsapp', 'at', 'pm', 'am', 'jpg', 'jpeg', 'png', ..._srvMiudas]
const _srvPalavras = t => _srvLimpa(t).split(' ').filter(p => /^[a-z]{2,}$/.test(p) && !_srvFora.includes(p))
function srvFotoDe(arquivo, gente) {
  const a = _srvPalavras(arquivo.replace(/\.[^.]+$/, ''))
  const l = gente.map(g => { const n = _srvPalavras(g.nome); return { g, n: a.includes(n[0]) ? n.filter(x => a.includes(x)).length : 0 } }).filter(x => x.n > 1).sort((x, y) => y.n - x.n)
  return l.length && (l.length === 1 || l[0].n > l[1].n) ? l[0].g : null
}

// ── Lista ───────────────────────────────────────────────────────────
const SRV_SIT = {
  conta:  { rotulo: 'Parece que já tem conta', curto: 'Tem conta?', dica: 'Confira se é a mesma pessoa', urgente: true },
  setor:  { rotulo: 'O setor foi desativado', curto: 'Sem setor', dica: 'Não aparece no organograma', urgente: true },
  foto:   { rotulo: 'Sem foto' }, ok: { rotulo: 'Com foto' },
  ligado: { rotulo: 'Já tem conta', curto: 'Com conta', dica: 'Aparece pela conta' }, saiu: { rotulo: 'Saíram', curto: 'Saiu', um: 'Saiu da Secretaria' },
}
const srvSit = s => { const u = estSetor(s.unidade_id); return !s.ativo ? 'saiu' : s.usuario_id ? 'ligado' : !u || !u.ativo ? 'setor' : s.parecida ? 'conta' : s.foto_url ? 'ok' : 'foto' }
const srvSigla = s => (estSetor(s.unidade_id) || {}).sigla || '—'
const srvChefe = u => EST.serv.find(s => s.ativo && s.chefia && s.unidade_id === u.id)
estDefs.servidores = {
  campos: {
    situacao: { titulo: 'Situação', valor: srvSit, opcoes: SRV_SIT },
    setor: { titulo: 'Setor', valor: s => s.unidade_id, nome: srvSigla, grupo: s => estNome(estSetor(s.unidade_id)), todos: 'Todos' },
  },
  marcas: { chefe: { rotulo: 'Só quem chefia', vale: s => s.chefia } },
  texto: s => [s.nome, s.funcao, srvSigla(s), (estSetor(s.unidade_id) || {}).nome, s.conta].join(' '), ordenar: estPorNome('nome'),
}
const SRV_CAMPOS = [
  { k: 'nome', r: 'Nome completo', obr: true, largo: true, limpa: srvNome, confere: v => v.length < 3 || v.length > 120 ? 'O nome deve ter de 3 a 120 letras.' : '' },
  { k: 'funcao', r: 'Função', largo: true, ph: 'Engenheira florestal', sug: () => EST.serv.map(s => s.funcao), dica: 'Como deve aparecer no organograma.', confere: v => v && v.length > 120 ? 'Use até 120 letras.' : '' },
  { k: 'unidade_id', r: 'Setor onde trabalha', t: 'escolha', obr: true, largo: true, ops: estOpLotacao, atual: s => `${srvSigla(s)} (desativado)` },
  { k: 'chefia', r: 'Chefia este setor', t: 'sim', largo: true, dica: 'Só aparece assim no organograma: não dá acesso a nada.' },
]
const srvRpc = async (fn, p) => { const { data, error } = await db.rpc(fn, p); return { data, error: error && { message: String(error.message || error).replace(/^servidores:\s*/, '') } } }
async function srvApagarArquivo(url) {
  if ((await fotoApagar(url)).error) toast('A foto saiu do organograma, mas o arquivo antigo não foi apagado. Avise quem cuida do sistema.', 'warning')
}
async function srvEnviarFoto(s, p) {
  let antes = null
  const r = await fotoGuardar('servidores', `${s.id}/${Date.now()}`, p, async url => { const x = await srvRpc('servidor_foto', { p_id: s.id, p_url: url, p_autorizou: true }); antes = x.data; return x })
  if (!r.error) await srvApagarArquivo(antes)
  return r
}

function srvTela(comum, el) {
  const b = (estreita, acao, icone, rotulo) => estreita ? `<button type="button" class="imt-cab-b" data-srv="${acao}" aria-label="${rotulo}">${bico(icone)}</button>` : `<button type="button" class="btn btn-secondary" data-srv="${acao}">${bico(icone)} ${rotulo}</button>`
  return cadTela({ ...comum, id: 'srv', el, chave: 'siguc_estrutura_servidores_tela', um: 'pessoa', varios: 'pessoas', fem: true, buscar: 'Buscar pessoa, função ou setor…',
    vazia: 'Ninguém cadastrado ainda. Traga a lista de uma planilha com nome, função e setor, ou cadastre um por um.',
    def: estDefs.servidores, lista: () => EST.serv, agrupar: { situacao: 'Situação', setor: 'Setor' }, novo: { rotulo: 'Nova pessoa', abrir: () => srvForm() },
    mais: e => b(e, 'planilha', 'upload', 'Trazer planilha') + (EST.serv.length ? b(e, 'fotos', 'camera', 'Várias fotos') : ''), clique: ev => { const x = ev.target.closest('[data-srv]'); if (x) ({ planilha: srvPlanilha, fotos: srvFotos })[x.dataset.srv]() },
    linha: s => ({ titulo: s.nome, meta: esc([s.funcao, srvSigla(s)].filter(Boolean).join(' · ')), sit: SRV_SIT[srvSit(s)].curto || SRV_SIT[srvSit(s)].rotulo, nivel: { conta: 'alerta', setor: 'erro', ok: 'feito', ligado: 'info' }[srvSit(s)] || 'neutro', extra: s.chefia ? 'Chefia' : '' }),
    foto: s => s.ativo ? cadFotoHTML({ nome: s.nome }) : '',
    aoDesenhar: f => { const s = EST.T.servidores.det; if (s && s.ativo) cadFotoLigar(f, { nome: s.nome, url: s.foto_url, certo: 'Foto guardada. Já aparece no organograma.' }, async p => await srvAutorizou() ? srvEnviarFoto(s, p) : { error: 'falta a autorização da pessoa.' }, () => estCarregar(s.id)) },
    titulo: s => s.nome, sub: s => esc([s.funcao, srvSigla(s)].filter(Boolean).join(' · ')), sit: s => [SRV_SIT[srvSit(s)].um || SRV_SIT[srvSit(s)].rotulo, { conta: 'alerta', setor: 'erro', ok: 'feito', ligado: 'info' }[srvSit(s)] || 'neutro'], passo: srvPasso, corpo: srvCorpo, acao: srvAcao })
}
const srvAutorizou = () => sigucConfirmar({ titulo: 'A pessoa autorizou?', texto: 'A foto aparece no organograma para quem usa o Sigabio. Ela é opcional: envie só com a autorização da pessoa.', ok: 'Autorizou, enviar' })
function srvPasso(s) {
  const q = srvSit(s)
  if (q === 'conta') return { texto: `Existe uma conta ativa com o nome ${s.parecida.nome}. Se for a mesma pessoa, ligue: ela aparece uma vez só.`, acao: 'ligar', rotulo: 'É a mesma pessoa' }
  if (q === 'setor') return { texto: 'O setor foi desativado e a pessoa sumiu do organograma. Diga onde ela trabalha agora.', acao: 'editar', rotulo: 'Escolher o setor' }
  if (q === 'saiu') return { texto: 'Esta pessoa não aparece mais no organograma.', acao: 'voltou', rotulo: 'Voltou para a Secretaria' }
  return null
}
function srvCorpo(s) {
  return cadFicha(SRV_CAMPOS, s, { titulo: 'Cadastro', botoes: s.ativo ? cadBtn('editar', 'Editar') + cadBtn('saiu', 'Saiu da Secretaria') : '' })
    + (s.ativo ? imtSec('Foto', s.foto_url ? imtDl([['Autorização', esc(`Informada por ${s.foto_por || '—'}, em ${imtDataHora(s.foto_em)}`)]]) + `<div class="imt-docs">${cadBtn('tirar-foto', 'Tirar a foto')}</div>` : '<p class="imt-nota">Clique no retrato, no alto da ficha, para pôr uma foto. Sem ela, aparecem as iniciais.</p>') : '')
    + (s.ativo ? imtSec('Conta no Sigabio', s.usuario_id ? `<p class="imt-nota">Ligada à conta de ${esc(s.conta)}. O organograma usa os dados da conta; o que faltar lá, vem daqui.</p><div class="imt-docs">${cadConta(s.usuario_id, 'Abrir a conta')}${cadBtn('desligar', 'Não é a mesma pessoa')}</div>`
      : `<p class="imt-nota">Não tem. Se ganhar uma, ligue aqui para a pessoa não aparecer duas vezes.</p><div class="imt-docs">${cadBtn('conta', 'Ligar a uma conta')}</div>`) : '')
}
function srvForm(s) {
  cadAbrir({ T: EST.T.servidores, titulo: s ? 'Editar cadastro' : 'Nova pessoa', campos: SRV_CAMPOS, d: s, pref: 'srv', certo: s ? 'Cadastro atualizado.' : 'Pessoa cadastrada. Já aparece no organograma.', fim: estCarregar,
    gravar: async x => { const { data, error } = await srvRpc('servidor_salvar', { p: { ...x, ...(s ? { id: s.id } : {}) } }); return { id: data, error } } })
}
async function srvAcao(acao, s) {
  const fim = (r, certo) => { if (!r.error && r.data && acao !== 'ligar') srvApagarArquivo(r.data); estFeito(r, certo, s.id) }
  if (acao === 'editar') srvForm(s)
  else if (acao === 'saiu') {
    if (!(await sigucConfirmar({ titulo: `${s.nome} saiu da Secretaria?`, texto: 'Sai do organograma, deixa de aparecer como chefia e a foto é apagada.', ok: 'Saiu', perigo: true }))) return
    fim(await srvRpc('servidor_ativo', { p_id: s.id, p_ativo: false }), 'Pessoa tirada do organograma.')
  } else if (acao === 'voltou') fim(await srvRpc('servidor_ativo', { p_id: s.id, p_ativo: true }), 'Pessoa de volta ao organograma. Confira o setor.')
  else if (acao === 'tirar-foto') {
    if (!(await sigucConfirmar({ titulo: 'Tirar a foto?', texto: 'O arquivo é apagado. No lugar, aparecem as iniciais.', ok: 'Tirar', perigo: true }))) return
    fim(await srvRpc('servidor_foto', { p_id: s.id, p_url: null, p_autorizou: null }), 'Foto tirada.')
  } else if (acao === 'ligar') fim(await srvRpc('servidor_conta', { p_id: s.id, p_usuario: s.parecida.id }), 'Ligada à conta.')
  else if (acao === 'desligar') fim(await srvRpc('servidor_conta', { p_id: s.id, p_usuario: null }), 'Conta desligada.')
  else if (acao === 'conta') {
    const usadas = new Set(EST.serv.map(x => x.usuario_id))
    cadAbrir({ T: EST.T.servidores, titulo: 'Ligar a uma conta', dentro: true, pref: 'srvc', rotulo: 'Ligar', certo: 'Ligada à conta.', fim: () => estCarregar(s.id),
      campos: [{ k: 'usuario', r: 'Conta desta pessoa', t: 'escolha', obr: true, largo: true, ops: () => EST.pessoas.filter(p => !usadas.has(p.id)).map(p => [p.id, p.nome_completo]) }], gravar: ({ usuario }) => srvRpc('servidor_conta', { p_id: s.id, p_usuario: usuario }) })
  }
}

// ── Planilha ────────────────────────────────────────────────────────
async function srvAbasDoArquivo(arq) {
  const dados = await arq.arrayBuffer()
  if (!/\.xlsx$/i.test(arq.name)) {
    let t = new TextDecoder('utf-8').decode(dados)
    if (t.includes('\uFFFD')) t = new TextDecoder('windows-1252').decode(dados)   // CSV salvo pelo Excel antigo
    return [srvCsv(t)]
  }
  await arqLibs('xlsx')
  const wb = new ExcelJS.Workbook(), cel = v => v == null ? '' : typeof v !== 'object' || v instanceof Date ? v : v.richText ? v.richText.map(t => t.text).join('') : 'result' in v ? cel(v.result) : 'text' in v ? cel(v.text) : ''
  await wb.xlsx.load(dados)
  return wb.worksheets.map(ws => { const l = []; ws.eachRow(r => l.push(Array.from(r.values).slice(1).map(cel))); return l })
}
async function srvModelo(botao) {
  const volta = btnEspera(botao)
  try {
    await arqLibs('xlsx')
    const wb = new ExcelJS.Workbook()
    arqAba(wb, 'Servidores', [['Nome', 40], ['Função', 32], ['Setor', 18], ['Chefia', 12]], [['Exemplo da Silva', 'Engenheira florestal', 'DEUC', ''], ['Outro Exemplo', 'Administrador', 'DAF', 'sim']])
    arqAba(wb, 'Siglas dos setores', [['Sigla', 18], ['Setor', 70]], EST.setores.filter(s => s.ativo && s.tipo !== 'colegiado').sort((a, b) => a.sigla.localeCompare(b.sigla, 'pt-BR')).map(s => [s.sigla, s.nome]))
    arqBaixar(await wb.xlsx.writeBuffer(), 'sigabio-modelo-servidores.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  } catch (e) { toast('O modelo não foi montado: ' + e.message, 'error') } finally { volta() }
}
function srvContexto() {
  const chefias = {}
  EST.cargos.filter(c => c.titular_id).forEach(c => { const s = EST.setores.find(x => x.sigla === c.unidade_sigla); if (s) chefias[s.id] = c.titular_nome })
  return { setores: EST.setores, servidores: EST.serv, chefias, contas: EST.pessoas.filter(p => !['brigadista', 'pesquisador_externo'].includes(p.perfil)).map(p => ({ nome: p.nome_completo, setor: estLotacao(p) === 'com' })) }
}
function srvPlanilha() {
  let lido = null, linhas = []
  const mapa = {}, ctx = srvContexto()
  const j = imtJanela('Trazer planilha de servidores', `<p class="imt-nota imt-nota-1">Excel (.xlsx) ou CSV, com uma pessoa por linha e os títulos <b>Nome</b> e <b>Setor</b>. <b>Função</b> e <b>Chefia</b> são opcionais. O resto da planilha é ignorado: CPF, matrícula e telefone não são lidos.</p>
    <div class="srv-arq"><label class="btn btn-secondary" for="srv-arq">${bico('upload')} Escolher o arquivo</label><input type="file" id="srv-arq" class="srv-esconde" accept=".xlsx,.csv,.txt"><button type="button" class="btn btn-secondary" id="srv-modelo">${bico('download')} Baixar um modelo</button></div>
    <div id="srv-previa" role="status"></div>`, 'Gravar', 860, { soConsulta: true })
  const cx = j.el.querySelector('#srv-previa')
  j.ok.disabled = true
  const vale = () => linhas.filter(l => ['novo', 'muda'].includes(l.vai))
  const desenhar = () => {
    linhas = srvConferir(lido.pessoas, ctx, mapa, lido.temFuncao, lido.temChefia)
    const n = v => linhas.filter(l => l.vai === v).length, ordem = Object.keys(SRV_VAI), faltam = new Map()
    linhas.forEach(l => { if (l.vai !== 'conta' && !srvSetor(l.setor, ctx.setores)) faltam.set(_srvLimpa(l.setor), l.setor) })
    const quantas = k => lido.pessoas.filter(p => _srvLimpa(p.setor) === k).length, ops = estOpLotacao()
    cx.innerHTML = `<p class="srv-resumo">${[`<b>${imtQtd(n('novo'), 'pessoa nova', 'pessoas novas')}</b>`, n('muda') && imtQtd(n('muda'), 'muda', 'mudam'), n('igual') && imtQtd(n('igual'), 'já está assim', 'já estão assim'), n('conta') + n('repetida') && imtQtd(n('conta') + n('repetida'), 'fica fora', 'ficam fora'), n('sem_setor') && `<span class="imt-erro">${imtQtd(n('sem_setor'), 'pessoa sem setor', 'pessoas sem setor')}</span>`].filter(Boolean).join(' · ')}</p>
      ${faltam.size ? `<fieldset class="srv-faltam"><legend>Não reconheci ${faltam.size === 1 ? 'este setor' : 'estes setores'}. Diga qual é:</legend>${[...faltam].map(([k, t], i) => `<div><label for="srv-de-${i}"><b>${esc(t || 'Sem setor escrito')}</b> <small>${imtQtd(quantas(k), 'pessoa', 'pessoas')}</small></label><select class="form-control" id="srv-de-${i}" data-srv-de="${esc(k)}"><option value="">Não gravar estas pessoas</option>${ops.map(([v, r]) => `<option value="${esc(v)}"${mapa[k] === v ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select></div>`).join('')}</fieldset>` : ''}
      <div class="table-wrap srv-tab"><table><thead><tr><th>Nome</th><th>Função</th><th>Setor</th><th>O que acontece</th></tr></thead><tbody>${[...linhas].sort((a, b) => ordem.indexOf(a.vai) - ordem.indexOf(b.vai) || a.linha - b.linha).map(l =>
        `<tr><td>${esc(l.nome)}${l.chefia ? ' <small>chefia</small>' : ''}</td><td>${esc(l.funcao || '—')}</td><td>${esc(l.unidade_id ? srvSigla(l) : l.setor || '—')}</td><td><span class="imt-${SRV_VAI[l.vai][1]}">${SRV_VAI[l.vai][0]}</span>${l.nota ? `<small>${esc(l.nota)}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>`
    const g = vale().length
    j.ok.disabled = !g; j.ok.textContent = g ? `Gravar ${imtQtd(g, 'pessoa', 'pessoas')}` : 'Gravar'
  }
  j.el.querySelector('#srv-modelo').addEventListener('click', ev => srvModelo(ev.currentTarget))
  cx.addEventListener('change', ev => { const k = ev.target.dataset.srvDe; if (k === undefined) return; mapa[k] = ev.target.value; const id = ev.target.id; desenhar(); const f = document.getElementById(id); if (f) f.focus() })
  j.el.querySelector('#srv-arq').addEventListener('change', async ev => {
    const arq = ev.target.files[0]
    if (!arq) return
    j.ok.disabled = true; cx.innerHTML = skeletonBlocoHTML(5)
    try {
      if (/\.xls$/i.test(arq.name)) throw new Error('Este é o formato antigo do Excel. Abra e salve como .xlsx ou CSV.')
      lido = srvLer(await srvAbasDoArquivo(arq))
      if (!lido) throw new Error('Não achei os títulos Nome e Setor. Confira a planilha ou use o modelo.')
      if (!lido.pessoas.length) throw new Error('Achei os títulos, mas nenhuma pessoa embaixo deles.')
      if (lido.pessoas.length > 1000) throw new Error('São mais de 1.000 linhas. Divida a planilha.')
      desenhar()
    } catch (e) { cx.innerHTML = `<p class="alert alert-danger">${esc(e.message || 'O arquivo não abriu.')}</p>` }
    ev.target.value = ''
  })
  j.ok.addEventListener('click', async () => {
    const l = vale().map(({ id, nome, funcao, unidade_id, chefia }) => ({ ...(id ? { id } : {}), nome, funcao, unidade_id, chefia }))
    if (!(await imtGravar(j.ok, () => srvRpc('servidores_importar', { p_linhas: l }), `Pronto: ${imtQtd(l.length, 'pessoa gravada', 'pessoas gravadas')}.`))) return
    j.fechar(); estCarregar()
  })
}

// ── Várias fotos ────────────────────────────────────────────────────
// Serve também para quem tem conta e ainda não pôs foto: vai para o perfil da pessoa, como em Usuários.
function srvGente() {
  const serv = EST.serv.filter(s => s.ativo && !s.usuario_id).map(s => ({ v: 's:' + s.id, id: s.id, nome: s.nome, sigla: srvSigla(s), foto: s.foto_url }))
  const conta = EST.pessoas.filter(p => estLotacao(p) === 'com').map(p => ({ v: 'c:' + p.id, id: p.id, conta: true, nome: p.nome_completo, sigla: estLotacoesDe(p.id)[0].sigla, foto: p.foto_url }))
  return [...serv, ...conta].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}
function srvFotos() {
  const gente = srvGente(), fotos = []
  const j = imtJanela('Várias fotos de uma vez', `<p class="imt-nota imt-nota-1">Dê a cada arquivo o nome da pessoa (<b>Maria Silva.jpg</b>) e eu ligo sozinho. Quando não tiver certeza, eu pergunto.</p>
    <div class="srv-arq"><label class="btn btn-secondary" for="srv-fotos">${bico('camera')} Escolher as fotos</label><input type="file" id="srv-fotos" class="srv-esconde" accept="image/*" multiple></div>
    <p class="srv-resumo" id="srv-f-resumo" role="status"></p><div class="srv-fotos" id="srv-f-lista"></div>
    <label class="imt-check srv-ok" hidden><input type="checkbox" id="srv-f-ok"> <span>Todas as pessoas destas fotos autorizaram o uso no organograma.</span></label>`, 'Enviar', 760)
  const q = s => j.el.querySelector(s), pessoa = f => gente.find(g => g.v === f.de), prontas = () => fotos.filter(f => f.de && !f.foi)
  const repetida = f => f.de && fotos.some(x => x !== f && x.de === f.de && !x.foi)
  const conta = () => {
    const l = prontas(), rep = l.some(repetida), falta = fotos.filter(f => !f.de && !f.erro && !f.foi).length
    q('#srv-f-resumo').textContent = fotos.length ? [imtQtd(l.length, 'foto pronta', 'fotos prontas'), falta ? `${falta} sem pessoa: ${falta === 1 ? 'não vai' : 'não vão'}` : '', rep ? 'há duas fotos para a mesma pessoa' : ''].filter(Boolean).join(' · ') : ''
    q('.srv-ok').hidden = !fotos.length
    j.ok.disabled = !l.length || rep || !q('#srv-f-ok').checked; j.ok.textContent = l.length ? `Enviar ${imtQtd(l.length, 'foto', 'fotos')}` : 'Enviar'
    fotos.forEach((f, i) => { const e = q(`[data-srv-foto="${i}"]`), p = pessoa(f); if (!e) return
      e.className = f.foi ? 'foi' : ''
      e.querySelector('p').textContent = f.erro || (f.foi ? 'Enviada' : repetida(f) ? 'Esta pessoa já está em outra foto' : p && p.foto ? 'Troca a foto que já existe' : f.de && f.achei === f.de ? 'Reconheci pelo nome do arquivo' : f.de ? '' : f.tinha ? `${f.tinha} já tem foto. Escolha o nome para trocar.` : 'De quem é esta foto?')
      e.querySelector('p').classList.toggle('imt-erro', !!f.erro || !!repetida(f)); if (f.foi) e.querySelectorAll('select, button').forEach(x => { x.disabled = true }) })
  }
  const desenhar = () => { q('#srv-f-lista').innerHTML = fotos.map((f, i) => `<div data-srv-foto="${i}">${f.url ? `<img src="${f.url}" alt="">` : '<span class="srv-sem"></span>'}<div><small>${esc(f.nome)}</small><select class="form-control" aria-label="Pessoa da foto ${esc(f.nome)}"${f.pacote ? '' : ' disabled'}><option value="">Ninguém: não enviar</option>${gente.map(g => `<option value="${esc(g.v)}"${g.v === f.de ? ' selected' : ''}>${esc(g.nome)} (${esc(g.sigla)})${g.foto ? ' · já tem foto' : ''}</option>`).join('')}</select><p></p>${f.pacote ? `<button type="button" class="btn btn-sm btn-secondary" data-srv-ajustar="${i}" aria-label="Ajustar a posição da foto ${esc(f.nome)}">Ajustar posição</button>` : ''}</div></div>`).join(''); conta() }
  const enquadrar = (f, p) => { f.pacote = p; if (f.url) URL.revokeObjectURL(f.url); f.url = URL.createObjectURL(p.foto) }
  j.ok.disabled = true
  q('#srv-fotos').addEventListener('change', async ev => {
    const novos = [...ev.target.files]
    ev.target.value = ''
    q('#srv-f-resumo').textContent = 'Abrindo as fotos…'
    for (const arq of novos.slice(0, 200 - fotos.length)) {
      const lida = await fotoDeArquivo(arq), leu = !lida.erro, g = leu && srvFotoDe(arq.name, gente)
      // quem já tem foto não é trocado sozinho: a pessoa pode ter escolhido a dela
      const de = g && !g.foto ? g.v : ''
      const f = { nome: arq.name, pacote: null, url: '', de, achei: de, tinha: g && g.foto ? g.nome : '', erro: lida.erro || '' }
      if (leu) enquadrar(f, await fotoPacote(lida))
      fotos.push(f)
    }
    desenhar()
  })
  q('#srv-f-lista').addEventListener('change', ev => { const f = fotos[ev.target.closest('[data-srv-foto]').dataset.srvFoto]; f.de = ev.target.value; f.erro = ''; conta() })
  q('#srv-f-lista').addEventListener('click', async ev => {
    const b = ev.target.closest('[data-srv-ajustar]'), i = b && b.dataset.srvAjustar, f = b && fotos[i]
    if (!f || f.foi) return
    const p = await fotoAjustar(await fotoDePacote(f.pacote), { nome: (pessoa(f) || {}).nome })
    if (!p) return
    enquadrar(f, p)
    q(`[data-srv-foto="${i}"] img`).src = f.url
  })
  q('#srv-f-ok').addEventListener('change', conta)
  j.ok.addEventListener('click', async () => {
    const l = prontas(), volta = btnEspera(j.ok)
    let feitas = 0
    const fila = [...l], um = async () => { for (let f; (f = fila.shift());) {
      const p = pessoa(f), r = await Promise.resolve(p.conta ? cadFotoDaConta(p.id, f.pacote, p.foto) : srvEnviarFoto(p, f.pacote)).catch(e => ({ error: e }))
      if (r.error) f.erro = 'Não foi: ' + (r.error.message || r.error); else { f.foi = true; f.erro = ''; feitas++ }
      q('#srv-f-resumo').textContent = `Enviando: ${feitas} de ${l.length}`
    } }
    await Promise.all([um(), um(), um()])
    volta(); conta()
    if (feitas) { j.salvo(); estCarregar() }
    if (feitas === l.length) { toast(`Pronto: ${imtQtd(feitas, 'foto enviada', 'fotos enviadas')}.`, 'success'); fotos.forEach(f => f.url && URL.revokeObjectURL(f.url)); j.fechar() }
    else toast(`${imtQtd(l.length - feitas, 'foto não foi enviada', 'fotos não foram enviadas')}. Veja o motivo em cada uma e tente de novo.`, 'error')
  })
}
