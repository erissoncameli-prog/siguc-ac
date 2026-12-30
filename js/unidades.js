// Unidades de Conservação: cadastro, gestor(a) e documentos. Prefixo uni. Listas e fichas na peça comum (js/cadastro.js).
// O(a) gestor(a) decide quem vê as demandas ao IMAC e quem recebe os avisos de CAR novo: só a chefia troca (o banco confere, migration 394).

const UNI = { ucs: [], docs: [], pessoas: [], info: {}, tela: null, telaDoc: null, abas: null, edita: false, editaDoc: false, chefia: false }

const UNI_ESFERA = { estadual: 'Estadual', federal: 'Federal', municipal: 'Municipal', privada: 'Privada' }
const UNI_CATEGORIA = {
  APA: 'APA — Área de Proteção Ambiental', ARIE: 'ARIE — Área de Relevante Interesse Ecológico', ESEC: 'ESEC — Estação Ecológica', FLOE: 'FLOE — Floresta Estadual', FLONA: 'FLONA — Floresta Nacional',
  MONA: 'MONA — Monumento Natural', PI: 'Parque', REBIO: 'REBIO — Reserva Biológica', RDS: 'RDS — Reserva de Desenvolvimento Sustentável', RESEX: 'RESEX — Reserva Extrativista',
  RPPN: 'RPPN — Reserva Particular do Patrimônio Natural', RVS: 'RVS — Refúgio de Vida Silvestre',
}
const UNI_GRUPO = { protecao_integral: 'Proteção Integral', uso_sustentavel: 'Uso Sustentável' }
const uniGrupoDe = cat => ['APA', 'ARIE', 'FLOE', 'FLONA', 'RESEX', 'RDS', 'RPPN'].includes(cat) ? 'uso_sustentavel' : 'protecao_integral'
const UNI_STATUS = { criada: 'Criada', em_regularizacao: 'Em regularização', regularizada: 'Regularizada', decreto_suspenso: 'Decreto suspenso', em_revisao: 'Em revisão' }
const UNI_REGIONAL = { baixo_acre: 'Baixo Acre', purus: 'Purus', jurua: 'Juruá', tarauaca_envira: 'Tarauacá / Envira', alto_acre: 'Alto Acre' }
const UNI_TIPO = {
  decreto_criacao: { rotulo: 'Decreto de criação', curto: 'Decretos' }, plano_manejo: { rotulo: 'Plano de manejo', curto: 'Planos' }, relatorio_tecnico: { rotulo: 'Relatório técnico', curto: 'Relatórios' },
  ata_reuniao: { rotulo: 'Ata de reunião', curto: 'Atas' }, mapeamento: { rotulo: 'Mapeamento' }, contrato: { rotulo: 'Contrato' }, outro: { rotulo: 'Outro documento', curto: 'Outros' },
}
const UNI_PENDENCIA = {
  gestor:   { rotulo: 'Falta gestor(a)', curto: 'Sem gestor(a)', dica: 'Os avisos vão para a chefia', urgente: true },
  conta:    { rotulo: 'Gestor(a) com conta desativada', curto: 'Conta desativada', dica: 'Ninguém lê os avisos', urgente: true },
  dados:    { rotulo: 'Faltam dados do cadastro', curto: 'Faltam dados' },
  completa: { rotulo: 'Cadastro completo', curto: 'Completas' },
}
// Só UC estadual precisa de gestor(a) e de regional: as outras são de outro órgão.
function uniFaltam(u) {
  return [['area_ha', 'área'], ['ato_criacao', 'ato de criação'], ['data_criacao', 'data de criação'], ['municipios', 'municípios'], ...(u.esfera === 'estadual' ? [['regional', 'regional da SEMA']] : [])]
    .filter(([k]) => u[k] == null || u[k] === '' || (Array.isArray(u[k]) && !u[k].length)).map(([, r]) => r)
}
function uniPendencia(u) {
  if (!u.gestor_id && u.esfera === 'estadual') return 'gestor'
  if (u.gestor_id && u.gestor && u.gestor.ativo === false) return 'conta'
  return uniFaltam(u).length ? 'dados' : 'completa'
}
const uniGestor = u => (u.gestor && u.gestor.nome_completo) || (UNI.info[u.id] || {}).gestor_nome || ''

const uniDef = {
  campos: {
    pendencia: { titulo: 'Pendência', valor: uniPendencia, opcoes: UNI_PENDENCIA },
    esfera: { titulo: 'Esfera', valor: u => u.esfera, opcoes: Object.fromEntries(cadPares(UNI_ESFERA).map(([k, r]) => [k, { rotulo: r }])) },
    grupo: { titulo: 'Grupo', valor: u => u.grupo, opcoes: Object.fromEntries(cadPares(UNI_GRUPO).map(([k, r]) => [k, { rotulo: r }])) },
    categoria: { titulo: 'Categoria', valor: u => u.categoria, nome: u => UNI_CATEGORIA[u.categoria] || u.categoria, todos: 'Todas' },
    status: { titulo: 'Situação', valor: u => u.status, nome: u => UNI_STATUS[u.status] || u.status, todos: 'Todas' },
  },
  texto: u => [u.codigo, u.nome, u.sigla, uniGestor(u), ...(u.municipios || [])].join(' '),
  ordenar: l => [...l].sort((a, b) => (a.esfera !== 'estadual') - (b.esfera !== 'estadual') || String(a.codigo).localeCompare(b.codigo, 'pt-BR')),
}
const uniDefDoc = {
  campos: {
    tipo: { titulo: 'Tipo', valor: d => d.tipo, opcoes: UNI_TIPO },
    uc: { titulo: 'UC', valor: d => d.uc_id, nome: d => uniNomeUC(d), sem: 'Documentos institucionais', todos: 'Todas' },
  },
  marcas: { restrito: { rotulo: 'Só para a equipe', vale: d => !d.publico } },
  texto: d => [d.titulo, d.descricao, d.arquivo_nome, uniNomeUC(d), (UNI_TIPO[d.tipo] || {}).rotulo].join(' '),
  ordenar: l => [...l].sort((a, b) => Object.keys(UNI_TIPO).indexOf(a.tipo) - Object.keys(UNI_TIPO).indexOf(b.tipo) || a.titulo.localeCompare(b.titulo, 'pt-BR')),
}
const uniNomeUC = d => d.unidades_conservacao ? d.unidades_conservacao.nome : 'Documento institucional'

const UNI_GESTOR = { k: 'gestor_id', r: 'Gestor(a) da UC', t: 'escolha', largo: true, vazio: 'Sem gestor(a) definido(a)', ops: () => UNI.pessoas.map(p => [p.id, p.nome_completo]), atual: u => `${uniGestor(u) || 'Gestor(a) atual'} (conta desativada)`,
  dica: 'Quem gere a UC vê as demandas dela ao IMAC e recebe os avisos de CAR novo.', trava: () => UNI.chefia ? '' : 'Só o secretário, o diretor ou a chefia do DEUC troca o(a) gestor(a).', ver: false }
const UNI_CAMPOS = [
  { k: 'codigo', r: 'Código', obr: true, ph: 'UC-001' },
  { k: 'sigla', r: 'Sigla', ph: 'RESEX-CM' },
  { k: 'nome', r: 'Nome oficial', obr: true, largo: true, ver: false, dica: 'Como está no ato de criação.' },
  { k: 'categoria', r: 'Categoria', t: 'escolha', obr: true, ops: cadPares(UNI_CATEGORIA) },
  { k: 'grupo', r: 'Grupo', t: 'escolha', obr: true, novo: 'protecao_integral', ops: cadPares(UNI_GRUPO) },
  { k: 'esfera', r: 'Esfera', t: 'escolha', obr: true, novo: 'estadual', ops: cadPares(UNI_ESFERA) },
  { k: 'status', r: 'Situação', t: 'escolha', obr: true, novo: 'criada', ops: cadPares(UNI_STATUS) },
  { k: 'area_ha', r: 'Área (ha)', rf: 'Área', t: 'numero', min: 0, un: 'ha' },
  { k: 'data_criacao', r: 'Data de criação', t: 'data' },
  { k: 'ato_criacao', r: 'Ato de criação', largo: true, ph: 'Decreto nº 12.345, de 01/01/2000' },
  { k: 'municipios', r: 'Municípios', t: 'lista', largo: true, dica: 'Separe por vírgula.', ph: 'Rio Branco, Senador Guiomard' },
  { k: 'regional', r: 'Regional da SEMA', t: 'escolha', vazio: 'Não definida', ops: cadPares(UNI_REGIONAL) },
  { k: 'telefone_contato', r: 'Telefone da unidade', t: 'tel', dica: 'Qualquer pessoa pode ver: só telefone e e-mail de trabalho.', confere: v => v && v.length > 20 ? 'Escreva um telefone só.' : '' },
  { k: 'email_contato', r: 'E-mail da unidade', t: 'email', confere: v => v && !/^\S+@\S+\.\S+$/.test(v) ? 'Confira o e-mail da unidade.' : '' },
  // "Não" não aparece na ficha: nas UCs de outros órgãos ninguém informou
  { k: 'tem_plano_manejo', r: 'Tem plano de manejo', rf: 'Plano de manejo', t: 'sim', ver: u => u.tem_plano_manejo ? `Sim${u.plano_manejo_ano ? `, de ${esc(u.plano_manejo_ano)}` : '. Falta o ano'}` : '' },
  { k: 'plano_manejo_ano', r: 'Ano do plano de manejo', t: 'numero', passo: 1, ver: false, confere: v => v && (!Number.isInteger(v) || v < 1980 || v > new Date().getFullYear() + 1) ? 'Confira o ano do plano de manejo.' : '' },
  UNI_GESTOR,
  { k: 'observacoes', r: 'Observações', t: 'area' },
]
const UNI_CAMPOS_DOC = [
  { k: 'titulo', r: 'Título', obr: true, largo: true, ver: false },
  { k: 'tipo', r: 'Tipo', t: 'escolha', obr: true, novo: 'plano_manejo', ops: cadPares(UNI_TIPO).map(([k, o]) => [k, o.rotulo]) },
  { k: 'uc_id', r: 'UC', t: 'escolha', vazio: 'Documento institucional', ops: () => UNI.ucs.map(u => [u.id, `${u.codigo} — ${u.nome}`]), ver: d => esc(uniNomeUC(d)) },
  { k: 'arquivo_url', r: 'Endereço do arquivo', obr: true, largo: true, ph: 'https://…', dica: 'O Sigabio guarda o link, não o arquivo.', confere: v => /^https?:\/\//i.test(v) ? '' : 'Cole o endereço completo, começando com https.', ver: false },
  { k: 'arquivo_nome', r: 'Nome do arquivo', ph: 'plano-manejo.pdf' },
  { k: 'data_documento', r: 'Data do documento', t: 'data' },
  { k: 'publico', r: 'Visível ao público', t: 'sim', largo: true, dica: 'Deixe desmarcado se tiver nome, CPF ou assunto interno.' },
  { k: 'descricao', r: 'Descrição', t: 'area' },
]

async function uniIniciar() {
  const eu = await cadEntrar()
  if (!eu) return
  UNI.edita = ['super_admin', 'gestor'].includes(eu.perfil)
  UNI.editaDoc = UNI.edita || eu.perfil === 'tecnico'
  cadMontar(gerarLayout('Unidades de Conservação', 'unidades'), imtAbasHTML('uni', 'O que ver', [{ id: 'unidades', rotulo: 'Unidades', icone: 'leaf' }, { id: 'documentos', rotulo: 'Documentos', icone: 'file-text' }]))
  const acoes = document.getElementById('uni-acoes')
  UNI.tela = cadTela({
    id: 'unic', el: document.getElementById('uni-unidades'), acoes, chave: 'siguc_unidades_tela', eu: eu.id, um: 'unidade', varios: 'unidades', fem: true, buscar: 'Buscar UC, município ou gestor(a)…',
    def: uniDef, lista: () => UNI.ucs, agrupar: { pendencia: 'Pendência', esfera: 'Esfera' }, novo: UNI.edita ? { rotulo: 'Nova unidade', abrir: () => uniEditar() } : null,
    linha: u => {
      const p = uniPendencia(u)
      return { titulo: u.nome, meta: esc([u.codigo, u.categoria === 'PI' ? 'Parque' : u.categoria, u.area_ha ? formatNum(u.area_ha, 0) + ' ha' : ''].filter(Boolean).join(' · ')),
        sit: { gestor: 'Sem gestor(a)', conta: 'Conta desativada', dados: `Falta ${uniFaltam(u).join(', ')}`, completa: UNI_ESFERA[u.esfera] || u.esfera }[p], nivel: { gestor: 'erro', conta: 'erro', dados: 'alerta', completa: 'neutro' }[p], extra: esc(uniGestor(u)) }
    },
    cabeca: u => u.codigo, titulo: u => u.nome, sub: u => esc([UNI_CATEGORIA[u.categoria] || u.categoria, UNI_GRUPO[u.grupo], UNI_ESFERA[u.esfera]].filter(Boolean).join(' · ')),
    sit: u => { const p = uniPendencia(u); return [p === 'dados' ? `Falta ${uniFaltam(u).join(', ')}` : { gestor: 'Sem gestor(a)', conta: 'Gestor(a) com conta desativada', completa: 'Cadastro completo' }[p], { gestor: 'erro', conta: 'erro', dados: 'alerta', completa: 'feito' }[p]] },
    foto: u => { const l = (UNI.info[u.id] || {}).logo_url; return l ? `<img class="uni-logo" src="${esc(l)}" alt="" onerror="this.remove()">` : '' },
    passo: uniPasso, corpo: uniCorpo, acao: uniAcao,
  })
  UNI.telaDoc = cadTela({
    id: 'unid', el: document.getElementById('uni-documentos'), acoes, chave: 'siguc_unidades_docs_tela', eu: eu.id, um: 'documento', varios: 'documentos', buscar: 'Buscar documento ou UC…',
    def: uniDefDoc, lista: () => UNI.docs, agrupar: { uc: 'UC', tipo: 'Tipo' }, agruparDe: 'uc', novo: UNI.editaDoc ? { rotulo: 'Novo documento', abrir: () => uniNovoDoc() } : null,
    linha: d => ({ titulo: d.titulo, meta: esc(uniNomeUC(d)), sit: (UNI_TIPO[d.tipo] || {}).rotulo || d.tipo, extra: d.publico ? 'Público' : '<span class="imt-alerta">Só para a equipe</span>' }),
    titulo: d => d.titulo, sub: d => esc(uniNomeUC(d)), sit: d => d.publico ? ['Visível ao público', 'feito'] : ['Só para a equipe', 'alerta'],
    passo: () => ({ texto: 'Abre em outra aba do navegador.', acao: 'ver', rotulo: 'Abrir o documento' }),
    corpo: d => cadFicha(UNI_CAMPOS_DOC, d, { titulo: 'Documento', botoes: d.uc_id ? cadBtn('uc', 'Ver a unidade') : '' }),
    acao: (a, d) => { if (a === 'ver') uniVer(d); else if (a === 'uc') uniIr('unidades', d.uc_id) },
  })
  UNI.abas = cadAbas({ unidades: UNI.tela, documentos: UNI.telaDoc })
  // #documentos: endereço antigo da aba, e para onde vai quem abre a página Documentos que saiu
  const { ver, item } = imtLerEndereco(), antigo = location.hash === '#documentos'
  if (antigo) history.replaceState(null, '', location.pathname + location.search)
  await UNI.abas.ir(antigo ? 'documentos' : ver)
  await uniCarregar(item)
}
async function uniIr(aba, item) { if (await UNI.abas.ir(aba)) (aba === 'unidades' ? UNI.tela : UNI.telaDoc).abrir(item) }

async function uniCarregar(item) {
  const [uc, dc, det, pes, vis] = await Promise.all([
    // colunas citadas (nunca '*'): o limite e o zoneamento pesam e não são usados aqui
    db.from('unidades_conservacao').select('id,codigo,nome,sigla,categoria,grupo,esfera,status,area_ha,ato_criacao,data_criacao,municipios,regional,observacoes,telefone_contato,email_contato,tem_plano_manejo,plano_manejo_ano,centroide,gestor_id,gestor:usuarios!unidades_conservacao_gestor_id_fkey(id,nome_completo,ativo,email,telefone)').eq('ativo', true).order('codigo'),
    imtTudo(() => db.from('documentos').select('*,unidades_conservacao(id,nome,codigo)').order('titulo').order('id')),
    fetch('../data/uc_detalhes.json').then(r => r.ok ? r.json() : {}).catch(() => ({})),
    UNI.edita ? db.from('usuarios').select('id,nome_completo,perfil').eq('ativo', true).neq('perfil', 'brigadista').order('nome_completo') : { data: [] },
    UNI.edita ? db.rpc('imac_minha_visao') : { data: null },
  ])
  cadFalhas([[uc, 'As unidades'], [dc, 'Os documentos']])
  if (!uc.error) UNI.ucs = uc.data || []
  if (!dc.error) UNI.docs = dc.data || []
  UNI.pessoas = pes.data || []
  UNI.chefia = !!(vis.data && vis.data.chefia)
  const porNome = new Map(Object.values(det || {}).filter(x => x && x.nome_full).map(x => [x.nome_full, x]))
  UNI.info = Object.fromEntries(UNI.ucs.map(u => [u.id, porNome.get(u.nome) || {}]))
  const est = UNI.ucs.filter(u => u.esfera === 'estadual')
  document.getElementById('uni-frase').textContent = `${imtQtd(UNI.ucs.length, 'unidade', 'unidades')}, ${est.length} ${est.length === 1 ? 'estadual' : 'estaduais'} · ${imtQtd(UNI.docs.length, 'documento', 'documentos')}`
  imtContar('uni-n-unidades', UNI.ucs.filter(u => ['gestor', 'conta'].includes(uniPendencia(u))).length, 'Sem gestor(a) que receba os avisos')
  const docs = UNI.abas.atual === 'documentos'
  UNI.tela.desenhar(docs ? undefined : item)
  UNI.telaDoc.desenhar(docs ? item : undefined)
}

// ── Unidade ─────────────────────────────────────────────────────────
function uniPasso(u) {
  const p = uniPendencia(u), quem = UNI.chefia ? '' : ' Quem define é o secretário, o diretor ou a chefia do DEUC.'
  if (p === 'gestor' || p === 'conta') {
    const texto = (p === 'gestor' ? 'Sem gestor(a), os avisos de CAR novo desta unidade vão para a chefia do DEUC.' : `${uniGestor(u)} não entra mais no Sigabio: os avisos desta unidade não chegam a ninguém.`) + quem
    return UNI.edita && UNI.chefia ? { texto, html: cadEscolha('Gestor(a)', UNI.pessoas.map(x => [x.id, x.nome_completo])), acao: 'definir', rotulo: 'Definir gestor(a)' } : { texto }
  }
  if (p === 'dados') return { texto: `Falta preencher: ${uniFaltam(u).join(', ')}.`, ...(UNI.edita ? { acao: 'editar', rotulo: 'Completar o cadastro' } : {}) }
  return null
}
// Enquadramento do mapa pelo tamanho da UC
const uniZoom = ha => ha > 5e5 ? 9 : ha > 1e5 ? 10 : ha > 2e4 ? 11 : ha > 3e3 ? 12 : 13
function uniMapa(u) {
  const c = u.centroide && u.centroide.coordinates
  return c ? cadLink(`mapa.html#v=${c[1].toFixed(5)},${c[0].toFixed(5)},${uniZoom(Number(u.area_ha) || 0)}&l=acre,uc`, 'Ver no mapa') : ''
}
function uniCorpo(u) {
  const g = u.gestor, info = UNI.info[u.id] || {}, docs = uniDefDoc.ordenar(UNI.docs.filter(d => d.uc_id === u.id))
  return cadFicha(UNI_CAMPOS, u, { titulo: 'Dados', mais: { Dados: [['Órgão gestor', esc(info.orgao_gestor || '')]] }, botoes: (UNI.edita ? cadBtn('editar', 'Editar') : '') + uniMapa(u) + cadLink(`relatorios.html?uc=${encodeURIComponent(u.id)}#car`, 'Abrir CAR na UC') })
    + imtSec('Gestor(a)', (uniGestor(u) ? imtDl([['Nome', esc(uniGestor(u))], ['Cargo', esc(!g && info.gestor_cargo || '')], ['E-mail', esc(g && g.email || '')], ['Telefone', esc(g && g.telefone || '')]]) : `<p class="imt-nota imt-nota-1">${u.esfera === 'estadual' ? 'Sem gestor(a) definido(a).' : 'Gerida por outro órgão.'}</p>`)
      + `<div class="imt-docs">${UNI.edita && UNI.chefia && u.gestor_id ? cadBtn('gestor', 'Trocar gestor(a)') : ''}</div>`)
    + imtSec('Documentos', cadLinhas(docs.map(d => [esc(d.titulo), esc((UNI_TIPO[d.tipo] || {}).rotulo || d.tipo), cadBtn('doc', 'Abrir', ` data-id="${esc(d.id)}" aria-label="Abrir ${esc(d.titulo)}"`)]), 'Nenhum documento desta unidade.')
      + `<div class="imt-docs">${UNI.editaDoc ? cadBtn('doc-novo', 'Adicionar documento') : ''}</div>`)
}
async function uniAcao(acao, u, botao) {
  if (acao === 'editar') uniEditar(u)
  else if (acao === 'doc') uniVer(UNI.docs.find(d => d.id === botao.dataset.id))
  else if (acao === 'doc-novo') uniNovoDoc(u.id)
  else if (acao === 'gestor') cadAbrir({ T: UNI.tela, titulo: 'Trocar gestor(a)', campos: [UNI_GESTOR], d: u, pref: 'uc', certo: 'Gestor(a) trocado(a).', gravar: x => cadTabela('unidades_conservacao', u, x), fim: uniCarregar })
  else if (acao === 'definir') {
    const id = cadEscolhido(botao)
    if (id && await imtGravar(botao, () => cadTabela('unidades_conservacao', u, { gestor_id: id }), 'Gestor(a) definido(a). Os avisos desta unidade passam a ir para essa pessoa.')) uniCarregar(u.id)
  }
}
function uniEditar(u) {
  cadAbrir({ T: UNI.tela, titulo: u ? 'Editar unidade' : 'Nova unidade', campos: UNI_CAMPOS, d: u, pref: 'uc', janela: 720, certo: u ? 'Unidade atualizada.' : 'Unidade cadastrada.', fim: uniCarregar,
    ligar: el => el.querySelector('#uc-categoria').addEventListener('change', ev => { if (ev.target.value) el.querySelector('#uc-grupo').value = uniGrupoDe(ev.target.value) }),
    gravar: x => cadTabela('unidades_conservacao', u, x) })
}

// ── Documento ───────────────────────────────────────────────────────
const uniUrl = u => /^https?:\/\//i.test(u || '') ? u : 'about:blank'   // link guardado antes da conferência: nunca roda script
function uniNovoDoc(uc) {
  const campos = uc ? UNI_CAMPOS_DOC.map(c => c.k === 'uc_id' ? { ...c, novo: uc } : c) : UNI_CAMPOS_DOC
  cadAbrir({ titulo: 'Novo documento', campos, pref: 'doc', certo: 'Documento adicionado.', gravar: x => cadTabela('documentos', null, x), fim: id => uniCarregar(uc || id) })
}
// Em outra aba: o SIGUC não mostra página de outro site dentro da tela (regra de segurança do vercel.json, frame-src)
function uniVer(d) { if (d) window.open(uniUrl(d.arquivo_url), '_blank', 'noopener') }

