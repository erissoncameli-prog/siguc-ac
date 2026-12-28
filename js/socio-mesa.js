// Diagnóstico Socioeconômico, mesa: questionários, pedidos de acesso e comunidades. Prefixo soc. Listas e fichas na peça comum (js/cadastro.js).
// Versões em js/socio-versoes.js, campanhas em js/socio-campanhas.js, fichas em js/socio-fichas.js, números em js/socio-indicadores.js.
// Toda escrita é por função socio_* e TODO acesso é decidido no banco (fn_socio_pode_de): a tela só deixa de oferecer o que ele recusaria.

const SOC = { cat: [], deps: [], acessos: [], versoes: [], camps: [], coms: [], fichas: null, terr: { municipios: [], ucs: [] }, T: {}, abas: null, admin: false, eu: null }
const SOC_NIVEL = { agregados: 'Números', leitor: 'Ler fichas', aplicador: 'Aplicar' }
const SOC_NIVEL_DIZ = { agregados: 'Números: as perguntas e os resultados, sem as fichas', leitor: 'Ler fichas: as respostas, sem nome nem localização', aplicador: 'Aplicar: entrevistar em campo' }
const SOC_PAPEL = { gestor: 'Gestor', aplicador: 'Aplicador', leitor: 'Lê fichas' }
const SOC_PAPEL_DIZ = [['gestor', 'Gestor: escreve as perguntas, monta a equipe e valida'], ['aplicador', 'Aplicador: entrevista em campo'], ['leitor', 'Lê fichas: vê as respostas, sem nome nem lugar']]
const SOC_SIT = {
  validar: { rotulo: 'Fichas para validar', dica: 'Chegaram do campo', urgente: true }, perguntas: { rotulo: 'Faltam as perguntas', dica: 'Nenhuma versão publicada' },
  abrir: { rotulo: 'Campanha para abrir' }, campanha: { rotulo: 'Pronto para campanha' }, campo: { rotulo: 'Em campo' }, acesso: { rotulo: 'Você pode consultar' },
  aguarda: { rotulo: 'Pedido em análise' }, sem: { rotulo: 'Sem acesso', dica: 'De outro departamento' }, fora: { rotulo: 'Arquivado' },
}
const SOC_COR = { validar: 'erro', perguntas: 'alerta', abrir: 'alerta', campanha: 'info', campo: 'feito', acesso: 'neutro', aguarda: 'alerta', sem: 'neutro', fora: 'neutro' }

// ── Banco ───────────────────────────────────────────────────────────
// Erro do banco vem como 'socio:<codigo>: <texto>': a pessoa lê só o texto.
function socErro(e) {
  if (!e) return null
  const m = /socio:[a-z_]+:\s*([\s\S]*)$/.exec(String(e.message || e))
  return m ? { message: m[1] } : cadErro(e)
}
const socRpc = async (fn, args) => { const { data, error } = await db.rpc(fn, args || {}); return { data, error: socErro(error) } }

// ── Regras ──────────────────────────────────────────────────────────
const socQ = id => SOC.cat.find(c => c.id === id) || {}
const socHoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Rio_Branco' }).format(new Date())
const socMais = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return imtDia(d) }
const socPeriodo = k => `${formatData(k.inicio)} a ${formatData(k.fim)}`
const socVersoes = id => SOC.versoes.filter(v => v.instrumento_id === id)
const socCamps = id => SOC.camps.filter(k => k.inst === id)
const socPublicada = id => socVersoes(id).find(v => v.status === 'publicado')
const socRascunho = id => socVersoes(id).find(v => v.status === 'rascunho')
const socParaValidar = l => l.reduce((n, k) => n + k.n_enviadas, 0)
const socTemAcesso = c => c.pode_gerir || c.pode_aplicar || c.pode_ler_fichas || (c.acessos_vigentes || []).length > 0
const socDeQuem = c => c.do_meu_departamento ? 'meu' : socTemAcesso(c) ? 'acesso' : 'outros'
function socSit(c) {
  if (!c.ativo) return 'fora'
  const l = socCamps(c.id), aberta = l.some(k => k.situacao === 'aberta')
  if (c.pode_gerir) {
    if (socParaValidar(l)) return 'validar'
    if (!c.versao_publicada) return 'perguntas'
    return aberta ? 'campo' : l.some(k => k.situacao === 'planejada') ? 'abrir' : 'campanha'
  }
  if (c.pode_ver) return aberta && socTemAcesso(c) ? 'campo' : 'acesso'
  return (c.pedidos_pendentes || []).length ? 'aguarda' : 'sem'
}
// O que a pessoa pode aqui, em palavras
function socMeuAcesso(c) {
  const l = []
  if (c.pode_gerir) l.push('Gestor')
  if (c.pode_aplicar) l.push('Aplicador')
  if (c.pode_ler_fichas && !c.pode_gerir) l.push('Lê fichas')
  for (const a of c.acessos_vigentes || []) l.push(`${SOC_NIVEL[a.nivel]} até ${formatData(a.data_fim)}`)
  if (!l.length && c.pode_ver) l.push(c.sou_admin ? 'Administração: perguntas e números, sem as fichas' : 'Perguntas e números')
  return l.join(' · ') || 'Nenhum'
}

const socDef = {
  campos: {
    situacao: { titulo: 'O que fazer', valor: socSit, opcoes: SOC_SIT },
    dono: { titulo: 'De quem é', valor: socDeQuem, opcoes: { meu: { rotulo: 'Do meu departamento' }, acesso: { rotulo: 'De outro, com acesso' }, outros: { rotulo: 'De outros departamentos' } } },
    departamento: { titulo: 'Departamento', todos: 'Todos', valor: c => c.unidade_org_id, nome: c => c.departamento_sigla },
  },
  texto: c => [c.codigo, c.titulo, c.finalidade, c.departamento_sigla, c.departamento_nome].join(' '), antiga: c => !c.ativo,
}

const SOC_CAMPOS = [
  { k: 'unidade_org_id', r: 'Departamento dono', t: 'escolha', obr: true, so: 'novo', largo: true, novo: () => SOC.deps.length === 1 ? SOC.deps[0].unidade_org_id : null, ops: () => SOC.deps.map(d => [d.unidade_org_id, `${d.sigla} — ${d.nome}`]), dica: 'É ele que decide quem vê as fichas.' },
  { k: 'codigo', r: 'Código', obr: true, so: 'novo', ph: 'PESCA', dica: 'De 2 a 10 letras. É o começo do número de cada ficha e não muda depois.', limpa: v => imtNorm(v).toUpperCase(), confere: v => /^[A-Z]{2,10}$/.test(v) ? '' : 'O código tem de 2 a 10 letras, sem espaço nem número.' },
  { k: 'unidade_analise', r: 'Quem é entrevistado', t: 'escolha', obr: true, novo: 'domicilio', ops: () => [['domicilio', 'Domicílio (família)'], ['pessoa', 'Pessoa'], ['comunidade', 'Comunidade'], ['estabelecimento', 'Estabelecimento']] },
  { k: 'titulo', r: 'Título', obr: true, largo: true, ver: false, confere: v => v.length < 3 ? 'Escreva o título.' : '' },
  { k: 'finalidade', r: 'Para que serve', t: 'area', obr: true, dica: 'Os outros departamentos leem isto antes de pedir acesso.', confere: v => v.length < 10 ? 'Explique para que serve, com pelo menos 10 letras.' : '' },
]

// ── Início ──────────────────────────────────────────────────────────
async function socIniciar() {
  const u = await cadEntrar()
  if (!u) return
  SOC.eu = u.id
  const layout = gerarLayout('Diagnóstico Socioeconômico — Questionários', 'socio-questionarios')
  cadMontar(layout, skeletonBlocoHTML(6))
  const [cat, deps] = await Promise.all([socRpc('socio_catalogo'), socRpc('socio_meus_departamentos')])
  if (cat.error || deps.error) { cadMontar(layout, `<p class="imt-nota imt-nota-1">Os questionários não carregaram. Confira a internet e abra a tela de novo. ${esc((cat.error || deps.error).message)}</p>`); return }
  SOC.cat = cat.data || []; SOC.deps = deps.data || []
  SOC.admin = SOC.cat.some(c => c.sou_admin) || SOC.deps.some(d => d.origem === 'admin')
  // Comunidades são cadastradas por quem gere algum questionário; as outras abas valem para todos
  const abas = [{ id: 'lista', rotulo: 'Questionários', icone: 'clipboard' }, { id: 'campanhas', rotulo: 'Campanhas', icone: 'map' }, { id: 'fichas', rotulo: 'Fichas', icone: 'file-text' }, { id: 'numeros', rotulo: 'Números', icone: 'bar-chart' }, { id: 'pedidos', rotulo: 'Pedidos de acesso', icone: 'key' },
    ...(SOC.admin || SOC.cat.some(c => c.pode_gerir) ? [{ id: 'comunidades', rotulo: 'Comunidades', icone: 'home' }] : [])]
  cadMontar(layout, imtAbasHTML('soc', 'O que ver', abas))
  if (!SOC.admin && !SOC.deps.length) document.getElementById('cad-falha').insertAdjacentHTML('afterend', '<p class="alert alert-warning" id="soc-semdep">Você não está lotado em nenhum departamento: não cria questionário nem entra em equipe. Peça a lotação à administração do Sigabio. Enquanto isso, pode pedir acesso aos questionários.</p>')
  const app = estreita => estreita ? `<a class="imt-cab-b" href="socio-app.html" target="_blank" rel="noopener" aria-label="App de campo">${bico('smartphone')}</a>` : `<a class="btn btn-secondary" href="socio-app.html" target="_blank" rel="noopener">${bico('smartphone')} App de campo</a>`
  SOC.T.lista = cadTela({
    id: 'socq', el: document.getElementById('soc-lista'), acoes: document.getElementById('soc-acoes'), chave: 'siguc_socio_tela', eu: u.id, um: 'questionário', varios: 'questionários', buscar: 'Buscar questionário ou departamento…',
    def: socDef, lista: () => SOC.cat, agrupar: { situacao: 'O que fazer', departamento: 'Departamento' }, fichaLarga: true, antigas: (n, a) => a ? 'Esconder os arquivados' : `Ver os arquivados (${n})`,
    novo: SOC.deps.length ? { rotulo: 'Novo questionário', abrir: () => socForm() } : null, mais: app, vazia: 'Nenhum questionário cadastrado na SEMA ainda.',
    linha: c => ({ titulo: c.titulo, meta: esc(`${c.codigo} · ${c.departamento_sigla}`), sit: SOC_SIT[socSit(c)].rotulo, nivel: SOC_COR[socSit(c)], extra: c.versao_publicada ? `versão ${esc(c.versao_publicada)}` : '' }),
    cabeca: c => c.codigo, titulo: c => c.titulo, sub: c => esc(`${c.departamento_sigla} — ${c.departamento_nome}`), sit: c => [SOC_SIT[socSit(c)].rotulo, SOC_COR[socSit(c)]],
    completar: socCompletar, passo: socPasso, corpo: socCorpo, acao: socAcao,
  })
  socCampMontar()
  socFichasMontar()
  socPedidosMontar()
  if (abas.some(a => a.id === 'comunidades')) socComunidadesMontar()
  // antes de tudo ser lido, a aba espera: socCarregar cuida dela no fim
  SOC.abas = cadAbas(SOC.T, { numeros: () => { if (SOC.pronto) socNumeros() }, fichas: () => { if (SOC.pronto) socFichasGarantir() } })
  document.getElementById('soc-numeros').innerHTML = skeletonBlocoHTML(6)
  const { ver, item } = imtLerEndereco()
  await SOC.abas.ir(ver)
  await socCarregar(item, true)
}

// jaTem: catálogo e departamentos acabaram de ser lidos na abertura
async function socCarregar(item, jaTem) {
  const um = async (k, q) => [k, await q]
  const partes = [
    um('acessos', imtTudo(() => db.from('socio_acessos').select('id,instrumento_id,usuario_id,nivel,justificativa,data_fim,status,parecer,criado_em,decidido_em,solicitante:usuarios!socio_acessos_usuario_id_fkey(nome_completo,email)').order('criado_em', { ascending: false }).order('id'))),
    um('versoes', imtTudo(() => db.from('socio_questionarios').select('id,instrumento_id,versao,status,publicado_em,hash_sha256,criado_em,atualizado_em').order('versao', { ascending: false }).order('id'))),
    um('coms', imtTudo(() => db.from('socio_comunidades').select('id,nome,cd_mun,uc_id,ativo').order('nome').order('id'))),
    um('terr', SOC.leuTerr ? { data: SOC.terr } : socRpc('socio_app_pacote')),
  ]
  if (!jaTem) partes.push(um('cat', socRpc('socio_catalogo')))
  const r = Object.fromEntries(await Promise.all(partes))
  if (r.cat && !r.cat.error) SOC.cat = r.cat.data || []
  const camps = await Promise.all(SOC.cat.filter(c => c.pode_ver).map(async c => { const x = await socRpc('socio_campanhas_resumo', { p_instrumento: c.id }); return { error: x.error, data: (x.data || []).map(k => ({ ...k, inst: c.id })) } }))
  cadFalhas([[r.cat, 'Os questionários'], [r.acessos, 'Os pedidos de acesso'], [r.versoes, 'As versões'], [camps.find(x => x.error), 'As campanhas'], [r.coms, 'As comunidades'], [r.terr, 'Os municípios e as Unidades de Conservação']])
  for (const k of ['acessos', 'versoes', 'coms']) if (!r[k].error) SOC[k] = r[k].data
  if (!r.terr.error && r.terr.data) { SOC.terr = { municipios: r.terr.data.municipios || [], ucs: r.terr.data.ucs || [] }; SOC.leuTerr = true }
  SOC.camps = camps.flatMap(x => x.data)
  const uso = SOC.cat.filter(c => c.ativo), campo = SOC.camps.filter(k => socCampSit(k) === 'campo').length
  document.getElementById('soc-frase').textContent = [imtQtd(uso.length, 'questionário', 'questionários'), campo && imtQtd(campo, 'campanha em campo', 'campanhas em campo')].filter(Boolean).join(' · ')
  imtContar('soc-n-fichas', socParaValidar(SOC.camps.filter(k => socQ(k.inst).pode_gerir)), 'Esperando a sua conferência')
  imtContar('soc-n-pedidos', SOC.acessos.filter(a => socPedSit(a) === 'decidir').length, 'Esperando a sua decisão')
  const aberta = SOC.abas.atual
  SOC.pronto = true
  for (const [k, T] of Object.entries(SOC.T)) if (k !== 'fichas') T.desenhar(aberta === k ? item : undefined)
  if (aberta === 'fichas' || SOC.fichas) await socFichasCarregar(aberta === 'fichas' ? item : undefined)
  if (aberta === 'numeros') socNumeros()
}

// ── Ficha do questionário ───────────────────────────────────────────
// A equipe só é lida para quem pode mexer nela
async function socCompletar(c) {
  if (!c.pode_gerir && !c.sou_admin) return { data: c }
  const { data, error } = await socRpc('socio_pessoas_do_departamento', { p_instrumento: c.id })
  return { data: { ...c, pessoas: error ? null : data || [] } }
}
function socPasso(c) {
  const s = socSit(c), l = socCamps(c.id), n = socParaValidar(l), rasc = socRascunho(c.id)
  if (s === 'validar') return { texto: `${n === 1 ? 'Uma ficha espera' : `${n} fichas esperam`} a sua conferência. Só as validadas entram nos números.`, acao: 'fichas', rotulo: 'Conferir as fichas' }
  if (s === 'perguntas') return rasc ? { texto: `A versão ${rasc.versao} ainda é rascunho. Confira as perguntas e publique para poder ir a campo.`, acao: 'perguntas', rotulo: 'Continuar as perguntas' }
    : { texto: 'Escreva as perguntas. O Sigabio abre um modelo curto para você começar.', acao: 'perguntas', rotulo: 'Escrever as perguntas' }
  if (s === 'abrir') return { texto: 'Há uma campanha montada que ainda não foi aberta. O app de campo só mostra as abertas.', acao: 'campanha', rotulo: 'Ver a campanha' }
  if (s === 'campanha') return { texto: `A versão ${c.versao_publicada} está publicada. Falta dizer quando, onde e com quem ela vai a campo.`, acao: 'novacampanha', rotulo: 'Criar a campanha' }
  if (s === 'aguarda') return { texto: `O seu pedido espera a decisão do gestor, no ${c.departamento_sigla}.`, acao: 'pedidos', rotulo: 'Ver o meu pedido' }
  if (s === 'sem') return { texto: `As perguntas, as fichas e os números são do ${c.departamento_sigla}. O gestor de lá decide quem vê.`, acao: 'pedir', rotulo: 'Pedir acesso' }
  if (s === 'fora') return c.pode_gerir || c.sou_admin ? { texto: 'Arquivado: não aparece para os outros departamentos nem no app de campo.', acao: 'ligar', rotulo: 'Voltar a usar' } : null
  return c.versao_publicada ? { texto: s === 'campo' ? 'Está em campo. Os números contam só as fichas já validadas.' : 'Veja o que as fichas validadas mostram.', acao: 'numeros', rotulo: 'Ver os números' } : null
}
function socCorpo(c) {
  const g = c.pode_gerir, adm = c.sou_admin
  const cadastro = cadFicha(SOC_CAMPOS, c, { titulo: 'O questionário', mais: { 'O questionário': [['Seu acesso', esc(socMeuAcesso(c))]] }, botoes: g || adm ? cadBtn('editar', 'Editar') + (adm ? cadBtn('dono', 'Trocar o departamento') : '') + (c.ativo ? cadBtn('ligar', 'Arquivar') : '') : '' })
  if (!c.pode_ver) return `<div class="imt-resto">${cadastro}</div>`
  const pedir = !g && !c.do_meu_departamento && !adm && Object.keys(SOC_NIVEL).some(n => !socNivelPreso(c, n))
  return `<div class="imt-resto">${socVersoesSec(c)}${socCampSec(c)}${cadastro}${pedir ? imtSec('Outras ações', `<div class="imt-docs imt-nota-1">${cadBtn('pedir', 'Pedir mais acesso')}</div>`) : ''}</div>
    ${g || adm ? `<div class="imt-lado">${socEquipeSec(c)}${socAcessosSec(c)}</div>` : ''}`
}
function socEquipeSec(c) {
  if (!c.pessoas) return imtSec('Equipe', '<p class="imt-erro imt-nota-1">A equipe não carregou. Abra o questionário de novo.</p>')
  const papeis = p => [...(p.e_chefe ? ['Gestor (chefe)'] : []), ...(p.papeis || []).filter(x => !(p.e_chefe && x === 'gestor')).map(x => SOC_PAPEL[x])]
  const com = c.pessoas.filter(p => papeis(p).length), sem = c.pessoas.length - com.length
  return imtSec('Equipe', cadLinhas(com.map(p => [esc(p.nome), esc(papeis(p).join(' · ')), cadBtn('papel', 'Mudar', ` data-p="${esc(p.usuario_id)}" aria-label="Mudar o papel de ${esc(p.nome)}"`)]), 'Ninguém tem papel neste questionário ainda.')
    + (sem ? `<div class="imt-docs">${cadBtn('papel', 'Dar papel a alguém')}</div>` : '')
    + `<p class="imt-nota">${c.pessoas.length ? `Aparecem só as pessoas do ${esc(c.departamento_sigla)}.` : `Ninguém está lotado no ${esc(c.departamento_sigla)}.`} Quem falta precisa da lotação, que o Super Admin registra. Quem é de outro departamento pede acesso.</p>`)
}
function socAcessosSec(c) {
  const l = SOC.acessos.filter(a => a.instrumento_id === c.id && a.usuario_id !== SOC.eu), vale = l.filter(a => ['vigor', 'decidir', 'gestor'].includes(socPedSit(a)))
  return imtSec('Quem é de fora', cadLinhas(vale.map(a => [esc(socPedNome(a)), esc(`${SOC_NIVEL[a.nivel]} · ${a.status === 'pendente' ? 'pedido em análise' : `até ${formatData(a.data_fim)}`}`), cadBtn('verpedido', 'Ver', ` data-p="${esc(a.id)}" aria-label="Ver o acesso de ${esc(socPedNome(a))}"`)]), 'Ninguém de outro departamento tem acesso.'))
}

// ── Ações do questionário ───────────────────────────────────────────
function socForm(c) {
  cadAbrir({ T: SOC.T.lista, titulo: c ? 'Editar o questionário' : 'Novo questionário', campos: SOC_CAMPOS, d: c, pref: 'sq', janela: 680, rotulo: c ? 'Salvar' : 'Criar', certo: c ? 'Questionário atualizado.' : 'Questionário criado. Agora, as perguntas.',
    gravar: async x => {
      const { data, error } = c ? await socRpc('socio_atualizar_instrumento', { p_id: c.id, p_titulo: x.titulo ?? null, p_finalidade: x.finalidade ?? null, p_unidade_analise: x.unidade_analise ?? null, p_ativo: null })
        : await socRpc('socio_criar_instrumento', { p_codigo: x.codigo, p_titulo: x.titulo, p_finalidade: x.finalidade, p_unidade_analise: x.unidade_analise, p_unidade_org_id: x.unidade_org_id })
      return { id: data, error }
    },
    fim: async id => { await socCarregar(id); if (!c) socEditor(socQ(id)) } })
}
async function socAcao(acao, c, botao) {
  const p = botao.dataset.p
  if (acao === 'editar') socForm(c)
  else if (acao === 'perguntas') socEditor(c, socRascunho(c.id))
  else if (acao === 'versao') socVersaoAcao(c, botao.dataset.o, SOC.versoes.find(v => v.id === p), botao)
  else if (acao === 'novacampanha') socCampForm(null, c.id)
  else if (acao === 'campanha') { const k = p || (socCamps(c.id).find(x => x.situacao === 'planejada') || {}).id; if (await SOC.abas.ir('campanhas')) SOC.T.campanhas.abrir(k) }
  else if (acao === 'fichas') socVerFichas({ quest: c.id, situacao: 'enviada' })
  else if (acao === 'numeros') { SOC.num = { quest: c.id }; SOC.abas.ir('numeros') }
  else if (acao === 'pedir') socPedir(c)
  else if (acao === 'pedidos') { if (await SOC.abas.ir('pedidos')) SOC.T.pedidos.abrir((SOC.acessos.find(a => a.instrumento_id === c.id && socPedSit(a) === 'meu') || {}).id) }
  else if (acao === 'verpedido') { if (await SOC.abas.ir('pedidos')) SOC.T.pedidos.abrir(p) }
  else if (acao === 'papel') socPapel(c, c.pessoas.find(x => x.usuario_id === p))
  else if (acao === 'dono') socDono(c)
  else if (acao === 'ligar') {
    const aberta = c.ativo && socCamps(c.id).some(k => k.situacao === 'aberta')
    if (c.ativo && !(await sigucConfirmar({ titulo: `Arquivar ${c.codigo}?`, texto: `${aberta ? 'Ele tem campanha em campo: encerre a campanha antes, se ninguém mais vai entrevistar.\n\n' : ''}Deixa de aparecer para os outros departamentos. As fichas continuam guardadas.`, ok: 'Arquivar', perigo: true }))) return
    if (await imtGravar(botao, () => socRpc('socio_atualizar_instrumento', { p_id: c.id, p_titulo: null, p_finalidade: null, p_unidade_analise: null, p_ativo: !c.ativo }), c.ativo ? 'Arquivado.' : 'Em uso de novo.')) socCarregar(c.id)
  }
}
// Papel de uma pessoa. Quem administra o SIGUC sem gerir o questionário precisa dizer por quê (fica na trilha).
const SOC_MOTIVO = { k: 'motivo', r: 'Motivo', t: 'area', obr: true, dica: 'Fica registrado na trilha de auditoria.', confere: v => v.length < 20 ? 'Explique com pelo menos 20 letras.' : '' }
function socPapel(c, p) {
  const livres = c.pessoas.filter(x => !x.e_chefe && !(x.papeis || []).length || (x.e_chefe && !(x.papeis || []).some(y => y !== 'gestor')))
  const campos = [
    ...(p ? [] : [{ k: 'quem', r: 'Pessoa', t: 'escolha', obr: true, ops: livres.map(x => [x.usuario_id, x.nome]) }]),
    { k: 'papeis', r: 'Papéis', t: 'marcas', novo: p ? (p.papeis || []).filter(x => !(p.e_chefe && x === 'gestor')) : [], ops: SOC_PAPEL_DIZ.filter(([k]) => !(p && p.e_chefe && k === 'gestor')), dica: p && p.e_chefe ? 'Já é gestor por ser chefe do departamento.' : '' },
    ...(c.pode_gerir ? [] : [SOC_MOTIVO]),
  ]
  cadAbrir({ T: SOC.T.lista, titulo: p ? `Papel de ${p.nome}` : 'Dar papel a alguém', campos, dentro: true, pref: 'sp', certo: 'Equipe atualizada.', gravar: async x => {
    const quem = p || c.pessoas.find(y => y.usuario_id === x.quem), antes = quem.papeis || [], quer = x.papeis || []
    const muda = Object.keys(SOC_PAPEL).filter(k => !(quem.e_chefe && k === 'gestor') && antes.includes(k) !== quer.includes(k))
    if (!muda.length) return { error: { message: 'nenhum papel foi mudado.' } }
    if (quem.usuario_id === SOC.eu && muda.includes('gestor') && !quer.includes('gestor') && !(await sigucConfirmar({ titulo: 'Deixar de ser gestor?', texto: 'Você perde agora o acesso de gestão deste questionário. Só outro gestor pode devolver.', ok: 'Deixar de ser gestor', perigo: true }))) return { desistiu: true }
    // o papel de gestor por último: tirado antes, os outros seriam recusados
    let feitos = 0
    for (const k of muda.sort((a, b) => (a === 'gestor') - (b === 'gestor'))) {
      const { error } = await socRpc('socio_definir_papel', { p_instrumento: c.id, p_usuario: quem.usuario_id, p_papel: k, p_ativo: quer.includes(k), p_justificativa: x.motivo || null })
      if (error) return { error: { message: error.message + (feitos ? ' Uma parte já foi gravada: feche e confira.' : '') } }
      feitos++
    }
    return { id: c.id }
  }, fim: () => socCarregar(c.id) })
}
function socDono(c) {
  cadAbrir({ T: SOC.T.lista, titulo: 'Trocar o departamento dono', dentro: true, pref: 'sd', rotulo: 'Trocar o departamento', perigo: true, certo: 'Departamento trocado. Dê os papéis às pessoas de lá.', antes: '<p>Os papéis de hoje deixam de valer, e quem é do novo departamento passa a ver o questionário.</p>',
    campos: [{ k: 'dep', r: 'Novo dono', t: 'escolha', obr: true, ops: SOC.deps.filter(d => d.unidade_org_id !== c.unidade_org_id).map(d => [d.unidade_org_id, `${d.sigla} — ${d.nome}`]) }, SOC_MOTIVO],
    gravar: x => socRpc('socio_transferir_instrumento', { p_id: c.id, p_unidade_org_id: x.dep, p_justificativa: x.motivo }), fim: () => socCarregar(c.id) })
}

// ── Pedidos de acesso ───────────────────────────────────────────────
const SOC_PED = { decidir: { rotulo: 'Esperando você', urgente: true }, meu: { rotulo: 'Seu pedido, em análise' }, gestor: { rotulo: 'Esperando o gestor', dica: 'Só ele decide' }, vigor: { rotulo: 'Em vigor' }, fim: { rotulo: 'Encerrados' } }
const SOC_PED_COR = { decidir: 'erro', meu: 'alerta', gestor: 'alerta', vigor: 'feito', fim: 'neutro' }
const socPedNome = a => (a.solicitante || {}).nome_completo || 'Pessoa não identificada'
const socPedSit = a => a.status === 'pendente' ? a.usuario_id === SOC.eu ? 'meu' : socQ(a.instrumento_id).pode_gerir ? 'decidir' : 'gestor' : a.status === 'aprovado' && a.data_fim >= socHoje() ? 'vigor' : 'fim'
const socPedRotulo = a => socPedSit(a) !== 'fim' ? SOC_PED[socPedSit(a)].rotulo : { aprovado: 'Prazo vencido', recusado: 'Recusado', revogado: 'Retirado', cancelado: 'Cancelado' }[a.status] || a.status
const socNivelPreso = (c, n) => (c.pedidos_pendentes || []).includes(n) || (c.acessos_vigentes || []).some(a => a.nivel === n)

function socPedidosMontar() {
  SOC.T.pedidos = cadTela({
    id: 'soca', el: document.getElementById('soc-pedidos'), chave: 'siguc_socio_pedidos_tela', eu: SOC.eu, um: 'pedido', varios: 'pedidos', buscar: 'Buscar pessoa ou questionário…',
    def: { campos: { situacao: { titulo: 'Situação', valor: socPedSit, opcoes: SOC_PED }, sentido: { titulo: 'De quem', valor: a => a.usuario_id === SOC.eu ? 'eu' : 'outros', opcoes: { eu: { rotulo: 'Que eu fiz' }, outros: { rotulo: 'De outras pessoas' } } }, quest: { titulo: 'Questionário', todos: 'Todos', valor: a => a.instrumento_id, nome: a => socQ(a.instrumento_id).titulo || 'Questionário' } },
      texto: a => [socPedNome(a), socQ(a.instrumento_id).codigo, socQ(a.instrumento_id).titulo, a.justificativa].join(' '), antiga: a => socPedSit(a) === 'fim' },
    lista: () => SOC.acessos, agrupar: { situacao: 'Situação', quest: 'Questionário' }, antigas: (n, a) => a ? 'Esconder os encerrados' : `Ver os encerrados (${n})`, vazia: 'Nenhum pedido. Para pedir acesso, abra o questionário de outro departamento.',
    linha: a => ({ titulo: a.usuario_id === SOC.eu ? socQ(a.instrumento_id).titulo || 'Questionário' : socPedNome(a), meta: esc(a.usuario_id === SOC.eu ? SOC_NIVEL[a.nivel] : `${SOC_NIVEL[a.nivel]} · ${socQ(a.instrumento_id).codigo || ''}`), sit: socPedRotulo(a), nivel: SOC_PED_COR[socPedSit(a)], extra: `até ${esc(formatData(a.data_fim))}` }),
    cabeca: () => 'Pedido de acesso', titulo: a => a.usuario_id === SOC.eu ? 'Seu pedido' : socPedNome(a), sub: a => esc(a.usuario_id === SOC.eu ? '' : (a.solicitante || {}).email || ''), sit: a => [socPedRotulo(a), SOC_PED_COR[socPedSit(a)]],
    passo: a => ({ decidir: { texto: `Pede para ${a.nivel === 'agregados' ? 'ver os números' : a.nivel === 'leitor' ? 'ler as fichas, sem nome nem localização' : 'entrevistar em campo'}.`, acao: 'aprovar', rotulo: 'Aprovar' },
      meu: { texto: `Quem decide é o gestor, no ${socQ(a.instrumento_id).departamento_sigla || 'departamento dono'}. Você recebe um aviso.` }, gestor: { texto: 'Só o gestor do questionário decide. Aqui você acompanha.' } })[socPedSit(a)] || null,
    corpo: a => {
      const c = socQ(a.instrumento_id), s = socPedSit(a), b = s === 'decidir' ? cadBtn('recusar', 'Recusar') : s === 'meu' ? cadBtn('cancelar', 'Cancelar o pedido') : s === 'vigor' && c.pode_gerir && a.usuario_id !== SOC.eu ? cadBtn('retirar', 'Retirar o acesso') : ''
      return imtSec('Pedido', imtDl([['Questionário', esc([c.codigo, c.titulo].filter(Boolean).join(' · '))], ['Precisa de', esc(SOC_NIVEL_DIZ[a.nivel])], ['Para quê', `<span class="cad-texto">${esc(a.justificativa)}</span>`], [a.status === 'aprovado' ? 'Vale até' : 'Pede até', esc(formatData(a.data_fim))], ['Pedido em', esc(imtDataHora(a.criado_em))], ['Decidido em', a.decidido_em ? esc(imtDataHora(a.decidido_em)) : ''], [{ recusado: 'Motivo', revogado: 'Motivo' }[a.status] || 'Resposta', a.parecer ? `<span class="cad-texto">${esc(a.parecer)}</span>` : '']])
        + (c.id ? `<div class="imt-docs">${cadBtn('quest', 'Ver o questionário')}</div>` : '')) + (b ? imtSec('Outras ações', `<div class="imt-docs imt-nota-1">${b}</div>`) : '')
    },
    acao: socPedAcao,
  })
}
async function socPedAcao(acao, a, botao) {
  const T = SOC.T.pedidos, form = o => cadAbrir({ T, dentro: true, pref: 'sa', fim: () => socCarregar(imtSeguinte(T, a.id)), ...o })
  const motivo = { k: 'texto', r: 'Motivo', t: 'area', obr: true, dica: 'Quem pediu recebe este texto.', confere: v => v.length < 5 ? 'Explique em poucas palavras.' : '' }
  if (acao === 'quest') { if (await SOC.abas.ir('lista')) SOC.T.lista.abrir(a.instrumento_id) }
  else if (acao === 'aprovar') form({ titulo: 'Aprovar o acesso', rotulo: 'Aprovar', certo: 'Acesso aprovado.', campos: [{ k: 'ate', r: 'Vale até', t: 'data', obr: true, novo: a.data_fim, dica: 'Pode encurtar o prazo pedido, nunca passar dele.', confere: v => v > a.data_fim ? `O pedido vai só até ${formatData(a.data_fim)}.` : v < socHoje() ? 'O prazo já passou.' : '' }, { k: 'texto', r: 'Resposta', t: 'area', linhas: 2 }],
    gravar: x => socRpc('socio_decidir_acesso', { p_acesso: a.id, p_aprovar: true, p_parecer: x.texto, p_data_fim: x.ate }) })
  else if (acao === 'recusar') form({ titulo: 'Recusar o acesso', rotulo: 'Recusar', perigo: true, certo: 'Pedido recusado.', campos: [motivo], gravar: x => socRpc('socio_decidir_acesso', { p_acesso: a.id, p_aprovar: false, p_parecer: x.texto, p_data_fim: null }) })
  else if (acao === 'retirar') form({ titulo: 'Retirar o acesso', rotulo: 'Retirar o acesso', perigo: true, certo: 'Acesso retirado.', antes: '<p>A pessoa perde o acesso agora.</p>', campos: [motivo], gravar: x => socRpc('socio_encerrar_acesso', { p_acesso: a.id, p_motivo: x.texto }) })
  else if (acao === 'cancelar') {
    if (!(await sigucConfirmar({ titulo: 'Cancelar o pedido?', texto: 'O gestor deixa de vê-lo.', ok: 'Cancelar o pedido', cancelar: 'Voltar', perigo: true }))) return
    if (await imtGravar(botao, () => socRpc('socio_encerrar_acesso', { p_acesso: a.id }), 'Pedido cancelado.')) socCarregar()
  }
}
function socPedir(c) {
  const hoje = socHoje(), max = socMais(hoje, 365)
  cadAbrir({ T: SOC.T.lista, titulo: 'Pedir acesso', dentro: true, pref: 'pd', rotulo: 'Enviar o pedido', certo: `Pedido enviado ao gestor, no ${c.departamento_sigla}.`, campos: [
    { k: 'nivel', r: 'O que você precisa', t: 'escolha', obr: true, ops: cadPares(SOC_NIVEL_DIZ).filter(([n]) => !socNivelPreso(c, n)), dica: 'Peça só o necessário.' },
    { k: 'just', r: 'Para que precisa', t: 'area', obr: true, dica: 'O gestor decide por este texto.', confere: v => v.length < 20 ? 'Explique com pelo menos 20 letras.' : '' },
    { k: 'ate', r: 'Até quando', t: 'data', obr: true, novo: socMais(hoje, 90), dica: 'No máximo um ano. Depois, o acesso termina sozinho.', confere: v => v < hoje ? 'O prazo já passou.' : v > max ? `O prazo vai no máximo até ${formatData(max)}.` : '' },
  ], gravar: x => socRpc('socio_pedir_acesso', { p_instrumento: c.id, p_nivel: x.nivel, p_justificativa: x.just, p_data_fim: x.ate }), fim: () => socCarregar(c.id) })
}

// ── Comunidades ─────────────────────────────────────────────────────
// Cadastro comum a todos os questionários. Lido da tabela, e não do pacote do app: ele só traz as em uso, e a tirada de uso sumia da tela.
const socMun = cd => (SOC.terr.municipios.find(m => m.cd_ibge === cd) || {}).nome || cd || ''
const socUc = id => (SOC.terr.ucs.find(u => u.id === id) || {}).nome || ''
const socMuns = () => SOC.terr.municipios.map(m => [m.cd_ibge, m.nome]), socUcs = () => SOC.terr.ucs.map(u => [u.id, u.nome])
const SOC_CAMPOS_COM = [
  { k: 'nome', r: 'Nome', obr: true, largo: true, ver: false, confere: v => v.length < 2 ? 'Escreva o nome.' : '' },
  { k: 'cd_mun', r: 'Município', t: 'escolha', obr: true, ops: socMuns, atual: c => c.cd_mun },
  { k: 'uc_id', r: 'Unidade de Conservação', t: 'escolha', vazio: 'Fora de UC', ops: socUcs, atual: () => 'UC fora da lista' },
]
const socGravarCom = (m, x) => socRpc('socio_salvar_comunidade', { p_nome: m.nome, p_cd_mun: m.cd_mun, p_uc_id: m.uc_id || null, p_id: m.id || null, p_ativo: m.ativo !== false, ...x })
function socComunidadesMontar() {
  const form = m => cadAbrir({ T: SOC.T.comunidades, titulo: m ? 'Editar a comunidade' : 'Nova comunidade', campos: SOC_CAMPOS_COM, d: m, pref: 'sm', certo: 'Comunidade salva.', gravar: async x => { const { data, error } = await socGravarCom({ ...m, ...x }); return { id: data, error } }, fim: id => socCarregar(id) })
  SOC.T.comunidades = cadTela({
    id: 'socm', el: document.getElementById('soc-comunidades'), acoes: document.getElementById('soc-acoes'), chave: 'siguc_socio_comunidades_tela', eu: SOC.eu, um: 'comunidade', varios: 'comunidades', fem: true, buscar: 'Buscar comunidade ou município…',
    def: { campos: { municipio: { titulo: 'Município', valor: m => m.cd_mun, nome: m => socMun(m.cd_mun) }, uc: { titulo: 'Unidade de Conservação', todos: 'Todas', valor: m => m.uc_id || 'nao', nome: m => socUc(m.uc_id) || 'Fora de UC' } }, texto: m => [m.nome, socMun(m.cd_mun), socUc(m.uc_id)].join(' '), antiga: m => !m.ativo },
    lista: () => SOC.coms, agrupar: { municipio: 'Município', uc: 'UC' }, antigas: (n, a) => a ? 'Esconder as fora de uso' : `Ver as fora de uso (${n})`, novo: { rotulo: 'Nova comunidade', abrir: () => form() },
    vazia: 'Nenhuma comunidade cadastrada. Quem entrevista escolhe desta lista ou escreve o nome, e você liga depois.',
    linha: m => ({ titulo: m.nome, meta: esc(socUc(m.uc_id) || 'Fora de UC'), sit: m.ativo ? 'Em uso' : 'Fora de uso', nivel: m.ativo ? 'feito' : 'neutro' }),
    titulo: m => m.nome, sub: m => esc(socMun(m.cd_mun)), sit: m => m.ativo ? ['Em uso: aparece no app de campo', 'feito'] : ['Fora de uso: não aparece no app', 'neutro'],
    passo: m => m.ativo ? null : { texto: 'Quem entrevista não encontra esta comunidade na lista.', acao: 'ligar', rotulo: 'Voltar a usar' },
    corpo: m => cadFicha(SOC_CAMPOS_COM, m, { titulo: 'Comunidade', botoes: cadBtn('editar', 'Editar') + (m.ativo ? cadBtn('ligar', 'Tirar de uso') : '') }) + imtSec('Onde é usada', '<p class="imt-nota imt-nota-1">Vale para todos os questionários da SEMA.</p>'),
    acao: async (a, m, b) => { if (a === 'editar') form(m); else if (await imtGravar(b, () => socGravarCom(m, { p_ativo: !m.ativo }), m.ativo ? 'Fora de uso.' : 'Em uso de novo.')) socCarregar(m.id) },
  })
}
