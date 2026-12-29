// Qualidade da Água — os cadastros que o resto do módulo usa: pontos, laboratórios, sondas e gabaritos. Prefixo apt.
// Listas e fichas na peça comum (js/cadastro.js); etiquetas e capacitação em js/agua-pontos-apoio.js.
// Criar é direto. Mudar o que existe passa pela função do banco, com senha e motivo (js/reautenticar.js), e vai só o que mudou.

const APT = { pontos: [], labs: [], sondas: [], gabaritos: [], coletas: [], ucs: [], limites: null, T: {}, abas: null, edita: false, falta: {} }
const APT_CLASSE = { especial: 'Especial', classe_1: 'Classe 1', classe_2: 'Classe 2', classe_3: 'Classe 3', classe_4: 'Classe 4' }
const APT_SONDA = { ativo: { rotulo: 'Em uso' }, manutencao: { rotulo: 'Em manutenção' }, baixado: { rotulo: 'Fora de uso' } }
const APT_COR = { lugar: 'alerta', gabarito: 'alerta', manutencao: 'alerta', ok: 'feito', ativo: 'feito', fora: 'neutro', baixado: 'neutro' }
const APT_SIT_PONTO = { lugar: { rotulo: 'Falta conferir o lugar', dica: 'A posição ainda não foi vista em campo' }, ok: { rotulo: 'Lugar conferido' }, fora: { rotulo: 'Fora de uso' } }
const APT_SIT_LAB = { gabarito: { rotulo: 'Sem gabarito', dica: 'O laudo é digitado à mão' }, ok: { rotulo: 'Em uso' }, fora: { rotulo: 'Fora de uso' } }

// ── Regras ──────────────────────────────────────────────────────────
const aptDe = (lista, id) => APT[lista].find(x => x.id === id) || {}
const aptOnde = p => geoLatLngDeGeom(p && p.geom)
const aptColetas = (coluna, id) => APT.coletas.filter(c => c[coluna] === id)
const aptGabaritos = lab => APT.gabaritos.filter(g => g.laboratorio_id === lab)
const aptSitPonto = p => !p.ativo ? 'fora' : p.coordenada_conferida ? 'ok' : 'lugar'
const aptSitLab = l => !l.ativo ? 'fora' : aptGabaritos(l.id).some(g => g.ativo) ? 'ok' : 'gabarito'
const aptUsados = k => () => APT.pontos.map(p => p[k])
const aptVezes = l => APT.falta.coletas ? 'coletas não carregaram' : imtQtd(l.length, 'coleta', 'coletas')
const aptSemLimite = classe => APT.limites && APT.limites.size && !APT.limites.has(classe)

// O gabarito em texto: o que está errado, em uma frase, ou ''
const APT_IDENT = { data_coleta: 'Data da coleta', procedencia: 'Lugar da coleta', numero_laudo: 'Número do laudo', recebimento: 'Recebimento no laboratório' }
function aptJsonErro(texto, numerico) {
  let o
  try { o = JSON.parse(texto) } catch (_) { return 'O texto não está no formato JSON. Confira vírgulas, aspas e chaves.' }
  if (!o || typeof o !== 'object' || Array.isArray(o) || !Object.keys(o).length) return 'Falta pelo menos um campo.'
  const nomes = numerico ? Object.fromEntries(AGUA_CAMPOS_TODOS) : APT_IDENT
  for (const [k, v] of Object.entries(o)) {
    if (!nomes[k]) return `“${k}” não é um campo do Sigabio. Confira como está escrito.`
    if (!v || ['top', 'left', 'width', 'height'].some(x => typeof v[x] !== 'number' || v[x] < 0 || v[x] > 1)) return `${nomes[k]}: top, left, width e height precisam ficar entre 0 e 1.`
    if (v.top + v.height > 1.001 || v.left + v.width > 1.001) return `${nomes[k]}: o quadro passa da borda da página.`
    if (numerico && !(Number.isInteger(v.casas_decimais) && v.casas_decimais >= 0)) return `${nomes[k]}: falta casas_decimais, um número inteiro.`
  }
  // sem os dois, o leitor não tem como saber se o papel é da coleta aberta
  return numerico || (o.data_coleta && o.procedencia) ? '' : 'Precisa de data_coleta e procedencia: é por elas que o Sigabio confere se o laudo é da coleta.'
}

// ── Filtros ─────────────────────────────────────────────────────────
const aptIguais = (titulo, k) => ({ titulo, valor: d => d[k] || 'nao', nome: d => d[k] || 'Não informado' })
const aptDefs = {
  pontos: { campos: { situacao: { titulo: 'O que falta', valor: aptSitPonto, opcoes: APT_SIT_PONTO }, bacia: { ...aptIguais('Bacia', 'bacia'), todos: 'Todas' }, rio: aptIguais('Rio', 'rio'), classe: { titulo: 'Classe', valor: p => p.classe_enquadramento, nome: p => APT_CLASSE[p.classe_enquadramento] } },
    texto: p => [p.nome, p.codigo_ana, ...(p.codigos_alias || []), p.municipio, p.rio, p.bacia].join(' '), antiga: p => !p.ativo },
  labs: { campos: { situacao: { titulo: 'Situação', valor: aptSitLab, opcoes: APT_SIT_LAB } }, texto: l => [l.nome, l.cnpj, l.responsavel_tecnico, l.email].join(' '), antiga: l => !l.ativo },
  sondas: { campos: { situacao: { titulo: 'Situação', valor: e => e.status, opcoes: APT_SONDA } }, texto: e => [e.nome, e.marca, e.modelo, e.numero_serie].join(' '), antiga: e => e.status === 'baixado' },
  gabaritos: { campos: { situacao: { titulo: 'Situação', valor: g => g.ativo ? 'ok' : 'fora', opcoes: { ok: { rotulo: 'Em uso' }, fora: { rotulo: 'Fora de uso' } } } }, texto: g => [aptDe('labs', g.laboratorio_id).nome, g.ancora_texto].join(' '), antiga: g => !g.ativo },
}

// ── Campos ──────────────────────────────────────────────────────────
const APT_OBS_LUGAR = { sec: 'Lugar', k: 'coordenada_observacao', r: 'Observação sobre o lugar', t: 'area', linhas: 2, ver: false, ph: 'De onde veio a coordenada' }
const APT_CAMPOS = {
  pontos: [
    { k: 'codigo_ana', r: 'Código ANA', obr: true, ph: '13438000', confere: (v, _, p) => !/^\d{6,10}$/.test(v) ? 'O código da ANA tem de 6 a 10 números.' : (o => o ? `Este código já é de ${o.nome}.` : '')(APT.pontos.find(o => o !== p && o.id !== (p && p.id) && (o.codigo_ana === v || (o.codigos_alias || []).includes(v)))) },
    { k: 'nome', r: 'Nome', obr: true, ph: 'Assis Brasil', ver: false },
    { k: 'municipio', r: 'Município', obr: true, sug: aptUsados('municipio') },
    { k: 'rio', r: 'Rio', obr: true, ph: 'Rio Acre', sug: aptUsados('rio'), dica: 'Escreva igual aos outros pontos do mesmo rio.' },
    { k: 'bacia', r: 'Bacia', sug: aptUsados('bacia'), dica: 'Sem certeza? Deixe em branco.' },
    { k: 'classe_enquadramento', r: 'Classe do rio', t: 'escolha', obr: true, novo: 'classe_2', ops: cadPares(APT_CLASSE), dica: () => APT.limites && APT.limites.size ? `Com limites do CONAMA no Sigabio: ${[...APT.limites].map(c => APT_CLASSE[c]).join(', ')}.` : 'Define os limites do CONAMA.' },
    { k: 'altitude_m', r: 'Altitude (m)', rf: 'Altitude', t: 'numero', un: 'm' },
    { k: 'uc_id', r: 'Unidade de Conservação', t: 'escolha', vazio: 'Fora de UC', ops: () => APT.ucs.map(u => [u.id, u.nome]), atual: () => 'UC não encontrada' },
    { k: 'observacoes', r: 'Observações', t: 'area', linhas: 2 },
    ...cadLugar(aptOnde), APT_OBS_LUGAR,
    { sec: 'Lugar', k: 'coordenada_conferida', r: 'Alguém já conferiu este lugar em campo', t: 'sim', largo: true, ver: false },
  ],
  labs: [
    { k: 'nome', r: 'Nome', obr: true, largo: true, ver: false },
    { k: 'cnpj', r: 'CNPJ', ph: 'Só números', limpa: v => v.replace(/\D/g, ''), confere: v => v && v.length !== 14 ? 'O CNPJ tem 14 números.' : '' },
    { k: 'acreditacao', r: 'Acreditação (ISO/IEC 17025)', ph: 'Número, se houver' },
    { k: 'responsavel_tecnico', r: 'Responsável técnico' }, { k: 'registro_conselho', r: 'Registro no conselho', ph: 'CRQ, CRBio…' },
    { k: 'email', r: 'E-mail', t: 'email' }, { k: 'telefone', r: 'Telefone', t: 'tel' },
    { k: 'observacoes', r: 'Observações', t: 'area', linhas: 2 },
  ],
  sondas: [
    { k: 'nome', r: 'Nome', obr: true, largo: true, ph: 'Sonda 1', dica: 'É o nome que aparece para escolher no app.', ver: false },
    { k: 'marca', r: 'Marca' }, { k: 'modelo', r: 'Modelo' }, { k: 'numero_serie', r: 'Número de série' }, { k: 'data_aquisicao', r: 'Data da compra', t: 'data' },
    { k: 'status', r: 'Situação', t: 'escolha', obr: true, novo: 'ativo', ops: e => cadPares(APT_SONDA).filter(([k]) => !(k === 'baixado' && e && pmoSemBaixa(e)) && !(k === 'ativo' && e && pmoConserto(e))).map(([k, o]) => [k, o.rotulo]), ver: false },
    { k: 'observacoes', r: 'Observações', t: 'area', linhas: 2 },
  ],
  gabaritos: [
    { k: 'laboratorio_id', r: 'Laboratório', t: 'escolha', obr: true, ops: () => APT.labs.filter(l => l.ativo).map(l => [l.id, l.nome]), atual: g => aptDe('labs', g.laboratorio_id).nome || 'Laboratório', ver: false },
    { k: 'versao', r: 'Versão', t: 'numero', obr: true, novo: 1, min: 1, passo: 1, confere: v => Number.isInteger(v) && v > 0 ? '' : 'A versão é um número inteiro.' },
    { k: 'ancora_texto', r: 'Texto que identifica o laboratório', obr: true, largo: true, dica: 'Um trecho que só aparece nos laudos dele.', confere: v => v.length < 3 ? 'Escreva pelo menos 3 letras.' : '' },
    { k: 'campos_identidade', r: 'Onde estão a data e o lugar (JSON)', t: 'area', obr: true, linhas: 8, ver: false, valor: g => JSON.stringify(g.campos_identidade || {}, null, 2), confere: v => aptJsonErro(v, false),
      novo: '{\n  "data_coleta": { "top": 0.1, "left": 0.6, "width": 0.3, "height": 0.02 },\n  "procedencia": { "top": 0.13, "left": 0.1, "width": 0.5, "height": 0.02 }\n}', dica: 'Cada quadro é uma fração da página, de 0 a 1.' },
    { k: 'campos', r: 'Onde está cada resultado (JSON)', t: 'area', obr: true, linhas: 12, ver: false, valor: g => JSON.stringify(g.campos || {}, null, 2), confere: v => aptJsonErro(v, true),
      novo: '{\n  "dbo": { "top": 0.3, "left": 0.7, "width": 0.16, "height": 0.02, "casas_decimais": 2 }\n}', dica: 'casas_decimais diz onde entra a vírgula. O quadro começa abaixo da linha da tabela, nunca em cima dela.' },
  ],
}
const APT_TIPO = {
  pontos:    { id: 'aptp', tabela: 'agua_pontos_coleta', funcao: 'agua_atualizar_ponto', um: 'ponto', este: 'este ponto', novo: 'Novo ponto', pref: 'pt', janela: 720 },
  labs:      { id: 'aptl', tabela: 'agua_laboratorios', funcao: 'agua_atualizar_laboratorio', um: 'laboratório', este: 'este laboratório', novo: 'Novo laboratório', pref: 'lab' },
  sondas:    { id: 'apts', tabela: 'agua_equipamentos', funcao: 'agua_atualizar_equipamento', um: 'sonda', fem: true, este: 'esta sonda', novo: 'Nova sonda', pref: 'son' },
  gabaritos: { id: 'aptg', tabela: 'agua_laudo_templates', funcao: 'agua_atualizar_laudo_template', um: 'gabarito', este: 'este gabarito', novo: 'Novo gabarito', pref: 'gab', janela: 720 },
}

// ── Início ──────────────────────────────────────────────────────────
async function aptIniciar() {
  const u = await cadEntrar()
  if (!u) return
  const casca = html => cadMontar(gerarLayout('Qualidade da Água — Pontos e Laboratórios', 'agua-pontos'), html)
  const { data: nivel, error } = await db.rpc('nivel_efetivo', { p_usuario: u.id, p_modulo_chave: 'agua' })
  if (error || !nivel || nivel === 'sem_acesso') { casca(`<p class="imt-nota imt-nota-1">${error ? 'Não foi possível conferir o seu acesso. Confira a internet e abra a tela de novo.' : 'Você não tem acesso ao módulo Qualidade da Água.'}</p>`); return }
  APT.edita = nivel === 'editar'
  casca(imtAbasHTML('apt', 'O que ver', [
    { id: 'pontos', rotulo: 'Pontos', icone: 'pin' }, { id: 'labs', rotulo: 'Laboratórios', icone: 'clipboard' }, { id: 'sondas', rotulo: 'Sondas', icone: 'droplet' },
    { id: 'gabaritos', rotulo: 'Gabaritos', icone: 'file-text' }, { id: 'etiquetas', rotulo: 'Etiquetas', icone: 'printer' }, { id: 'capacitacao', rotulo: 'Capacitação', icone: 'users' }]))
  const T = APT.T, tela = (tipo, o) => cadTela({ acoes: document.getElementById('apt-acoes'), eu: u.id, id: APT_TIPO[tipo].id, el: document.getElementById('apt-' + tipo), chave: `siguc_agua_${tipo}_tela`, def: aptDefs[tipo], lista: () => APT[tipo],
    um: APT_TIPO[tipo].um, fem: APT_TIPO[tipo].fem, novo: APT.edita ? { rotulo: APT_TIPO[tipo].novo, abrir: () => aptForm(tipo) } : null, acao: (a, d, b) => aptAcao(tipo, a, d, b), agrupar: { situacao: 'Situação' }, ...o })
  T.pontos = tela('pontos', { varios: 'pontos', buscar: 'Buscar ponto, rio ou código…', agrupar: { situacao: 'O que falta', bacia: 'Bacia', rio: 'Rio' }, antigas: (n, a) => a ? 'Esconder os fora de uso' : `Ver os fora de uso (${n})`,
    linha: p => ({ titulo: p.nome, meta: esc(`${p.rio} · ${p.codigo_ana}`), sit: APT_SIT_PONTO[aptSitPonto(p)].rotulo, nivel: APT_COR[aptSitPonto(p)], extra: esc(aptVezes(aptColetas('ponto_id', p.id))) }),
    cabeca: p => p.codigo_ana, titulo: p => p.nome, sub: p => esc([p.rio, p.municipio].join(' · ')), sit: p => [APT_SIT_PONTO[aptSitPonto(p)].rotulo, APT_COR[aptSitPonto(p)]], passo: aptPassoPonto, corpo: aptCorpoPonto })
  T.labs = tela('labs', { varios: 'laboratórios', buscar: 'Buscar laboratório…', antigas: (n, a) => a ? 'Esconder os fora de uso' : `Ver os fora de uso (${n})`,
    linha: l => ({ titulo: l.nome, meta: esc(l.responsavel_tecnico || 'Sem responsável técnico'), sit: APT_SIT_LAB[aptSitLab(l)].rotulo, nivel: APT_COR[aptSitLab(l)], extra: esc(aptVezes(aptColetas('laboratorio_id', l.id))) }),
    titulo: l => l.nome, sit: l => [APT_SIT_LAB[aptSitLab(l)].rotulo, APT_COR[aptSitLab(l)]], corpo: aptCorpoLab,
    passo: l => !APT.edita || aptSitLab(l) !== 'gabarito' ? null : { texto: 'Sem gabarito, o Sigabio não lê o PDF deste laboratório: cada valor é digitado à mão.', acao: 'gabarito', rotulo: 'Cadastrar o gabarito' } })
  T.sondas = tela('sondas', { varios: 'sondas', buscar: 'Buscar sonda…', antigas: (n, a) => a ? 'Esconder as fora de uso' : `Ver as fora de uso (${n})`, vazia: 'Nenhuma sonda cadastrada. A sonda em uso aparece para escolher no app de coleta.',
    linha: e => ({ titulo: e.nome, meta: esc([e.marca, e.modelo].filter(Boolean).join(' ') || 'Marca não informada'), sit: (APT_SONDA[e.status] || {}).rotulo, nivel: APT_COR[e.status], extra: esc(aptVezes(aptColetas('equipamento_id', e.id))) }),
    titulo: e => e.nome, sub: e => esc([e.marca, e.modelo].filter(Boolean).join(' ')), sit: e => [e.status === 'ativo' ? 'Em uso: aparece no app' : `${(APT_SONDA[e.status] || {}).rotulo}: não aparece no app`, APT_COR[e.status]],
    corpo: e => cadFicha(APT_CAMPOS.sondas, e, { titulo: 'Sonda', botoes: !APT.edita ? '' : cadBtn('editar', 'Editar') + cadPares(APT_SONDA).filter(([k]) => k !== e.status && !(k === 'baixado' && pmoSemBaixa(e)) && !(k !== 'baixado' && (pmoConserto(e) || (e.status === 'baixado' && pmoDe(e))))).map(([k]) => cadBtn('situacao', { ativo: 'Voltar a usar', manutencao: 'Mandar para manutenção', baixado: 'Tirar de uso' }[k], ` data-para="${k}"`)).join('') }) + pmoSecao(e) + aptUltimas(aptColetas('equipamento_id', e.id), 'Nenhuma coleta com esta sonda.', true) })
  T.gabaritos = tela('gabaritos', { varios: 'gabaritos', buscar: 'Buscar gabarito…', antigas: (n, a) => a ? 'Esconder os fora de uso' : `Ver os fora de uso (${n})`,
    linha: g => ({ titulo: aptDe('labs', g.laboratorio_id).nome || 'Laboratório', meta: `Versão ${esc(g.versao)}`, sit: g.ativo ? 'Em uso' : 'Fora de uso', nivel: g.ativo ? 'feito' : 'neutro', extra: imtQtd(Object.keys(g.campos || {}).length, 'resultado', 'resultados') }),
    titulo: g => aptDe('labs', g.laboratorio_id).nome || 'Laboratório', sub: g => `Versão ${esc(g.versao)}`, sit: g => g.ativo ? ['Em uso na leitura dos laudos', 'feito'] : ['Fora de uso', 'neutro'], corpo: aptCorpoGabarito })
  aptApoioMontar()
  APT.abas = cadAbas(T, { etiquetas: aptPendentes, capacitacao: aptCapacitacao })
  const { ver, item } = imtLerEndereco(), antigo = { labs: 'labs', equip: 'sondas', templates: 'gabaritos', etiquetas: 'etiquetas', capacitacao: 'capacitacao' }[location.hash.slice(1)]   // link salvo antes das abas novas
  await APT.abas.ir(ver || antigo)
  await aptCarregar(item)
  pmoDoEndereco(aptSondaDoBem)
}
// O que chegou do Patrimônio vira sonda: marca, modelo, série e compra vêm de lá; o nome que o coletor vê é dado aqui
const aptSondaDoBem = bem => aptForm('sondas', null, { titulo: 'Completar o cadastro da sonda', antes: `<p>${esc(pmoNome(bem))}, ${esc(bem.codigo)}.</p>`, campos: pmoCampos(APT_CAMPOS.sondas, bem), gravar: x => pmoGravar(bem, false, x, y => aptGravar('sondas', null, y)) })

async function aptCarregar(item) {
  const r = Object.fromEntries(await Promise.all([
    ['pontos', db.from('agua_pontos_coleta').select('*').order('nome')], ['labs', db.from('agua_laboratorios').select('*').order('nome')], ['sondas', db.from('agua_equipamentos').select('*').order('nome')],
    ['gabaritos', db.from('agua_laudo_templates').select('*').order('versao', { ascending: false })], ['ucs', db.from('unidades_conservacao').select('id,nome').order('nome')], ['limites', db.from('agua_limites_conama').select('classe')],
    ['coletas', imtTudo(() => db.from('vw_agua_coletas_detalhe').select('id,ponto_id,laboratorio_id,equipamento_id,ponto_nome,data_coleta,campanha_nome,iqa,iqa_faixa,status').order('data_coleta', { ascending: false }).order('id'))],
    ['pat', pmoCarregar('agua').then(() => ({ data: null }))],
  ].map(async ([k, q]) => [k, await q])))
  delete r.pat
  pmoEspera(aptSondaDoBem)
  cadFalhas([[r.pontos, 'Os pontos'], [r.labs, 'Os laboratórios'], [r.sondas, 'As sondas'], [r.gabaritos, 'Os gabaritos'], [r.ucs, 'As Unidades de Conservação'], [r.coletas, 'As coletas']])
  for (const [k, x] of Object.entries(r)) { APT.falta[k] = !!x.error; if (!x.error) APT[k] = k === 'limites' ? new Set((x.data || []).map(l => l.classe)) : x.data || [] }
  document.getElementById('apt-frase').textContent = imtQtd(APT.pontos.filter(p => p.ativo).length, 'ponto em uso', 'pontos em uso')
  imtContar('apt-n-labs', APT.labs.filter(l => aptSitLab(l) === 'gabarito').length, 'Laboratório sem gabarito')
  for (const [k, T] of Object.entries(APT.T)) T.desenhar(APT.abas.atual === k ? item : undefined)
}

// ── Fichas ──────────────────────────────────────────────────────────
function aptUltimas(l, vazio, comPonto) {
  return imtSec('Últimas coletas', APT.falta.coletas ? '<p class="imt-erro imt-nota-1">As coletas não carregaram. Atualize a página.</p>'
    : cadLinhas(l.slice(0, 6).map(c => [esc(comPonto ? c.ponto_nome : c.campanha_nome || formatData(c.data_coleta)), esc([formatData(c.data_coleta), c.iqa != null ? `IQA ${formatNum(c.iqa, 1)}, ${c.iqa_faixa}` : '', AGUA_SITUACAO[c.status]].filter(Boolean).join(' · ')), cadLink(`agua-campanha.html?coleta=${c.id}`, 'Abrir')]), vazio) + (l.length > 6 ? `<p class="imt-nota">Aparecem as 6 mais novas, de ${l.length}.</p>` : ''))
}
const aptPassoPonto = p => !APT.edita ? null : !p.ativo ? { texto: 'Fora de uso: não aparece no app nem na campanha.', acao: 'ligar', rotulo: 'Voltar a usar' }
  : p.coordenada_conferida ? null : { texto: 'Ninguém confirmou em campo que o ponto fica aqui. Quando alguém for até lá, registre.', acao: 'conferir', rotulo: 'Lugar conferido em campo' }
function aptCorpoPonto(p) {
  const ll = aptOnde(p), alias = (p.codigos_alias || []).filter(Boolean)
  return cadFicha(APT_CAMPOS.pontos, p, { titulo: 'Ponto', botoes: !APT.edita ? '' : cadBtn('editar', 'Editar') + (p.ativo ? cadBtn('ligar', 'Tirar de uso') : ''),
    mais: { Ponto: [['Outros códigos', esc(alias.join(', '))]], Lugar: [['Latitude e longitude', cadLugarTexto(ll)], ['Observação', `<span class="cad-texto">${esc(p.coordenada_observacao || 'Nenhuma')}</span>`], ['No mapa', cadLugarLink(ll)]] } })
    + (aptSemLimite(p.classe_enquadramento) ? `<p class="imt-nota imt-alerta">A ${esc(APT_CLASSE[p.classe_enquadramento])} ainda não tem limites do CONAMA no Sigabio: as coletas deste ponto ficam sem essa conferência.</p>` : '')
    + aptUltimas(aptColetas('ponto_id', p.id), 'Nenhuma coleta neste ponto.')
}
function aptCorpoLab(l) {
  return cadFicha(APT_CAMPOS.labs, l, { titulo: 'Laboratório', botoes: !APT.edita ? '' : cadBtn('editar', 'Editar') + cadBtn('ligar', l.ativo ? 'Tirar de uso' : 'Voltar a usar') })
    + imtSec('Gabaritos', cadLinhas(aptGabaritos(l.id).map(g => [`Versão ${esc(g.versao)}`, g.ativo ? 'Em uso' : 'Fora de uso', cadBtn('ver-gabarito', 'Abrir', ` data-id="${esc(g.id)}" aria-label="Abrir o gabarito versão ${esc(g.versao)}"`)]), 'Nenhum gabarito cadastrado.'))
    + aptUltimas(aptColetas('laboratorio_id', l.id), 'Nenhuma coleta com laudo deste laboratório.', true)
}
// A folha do laudo com os quadros que o leitor procura: posição errada aparece aqui antes de atrapalhar um lançamento.
function aptFolha(g) {
  const quadro = (o, cor, nomes) => Object.entries(o || {}).map(([k, v]) => `<rect x="${v.left * 210}" y="${v.top * 297}" width="${v.width * 210}" height="${v.height * 297}" fill="${cor}" fill-opacity=".25" stroke="${cor}" stroke-width=".7"><title>${esc(nomes[k] || k)}</title></rect>`).join('')
  return `<svg class="apt-folha" viewBox="0 0 210 297" role="img" aria-label="Página do laudo com os quadros marcados"><rect width="210" height="297" fill="#fff" stroke="#C9CFCB"/>${quadro(g.campos_identidade, '#B45309', APT_IDENT)}${quadro(g.campos, '#166534', AGUA_CAMPO_ROTULO)}</svg>`
}
function aptCorpoGabarito(g) {
  const lista = (o, nomes, casas) => cadLinhas(Object.entries(o || {}).sort((a, b) => a[1].top - b[1].top).map(([k, v]) => [esc(nomes[k] || k), casas ? imtQtd(v.casas_decimais, 'casa decimal', 'casas decimais') : '']), 'Nenhum.')
  return cadFicha(APT_CAMPOS.gabaritos, g, { titulo: 'Gabarito', botoes: !APT.edita ? '' : cadBtn('editar', 'Editar') + cadBtn('versao', 'Nova versão a partir desta') + cadBtn('ligar', g.ativo ? 'Tirar de uso' : 'Voltar a usar') })
    + imtSec('Onde o Sigabio procura', `<div class="apt-pagina">${aptFolha(g)}<p class="imt-nota">Verde: resultados. Laranja: data e lugar, usados para conferir se o papel é da coleta certa.</p></div>`)
    + imtSec('Resultados', lista(g.campos, AGUA_CAMPO_ROTULO, true)) + imtSec('Conferência do papel', lista(g.campos_identidade, APT_IDENT))
}

// ── Gravar ──────────────────────────────────────────────────────────
// "Nome: de X para Y", para a janela da senha dizer o que vai mudar
function aptMudancas(campos, d, x) {
  const t = h => { const e = document.createElement('i'); e.innerHTML = h || 'vazio'; return e.textContent.slice(0, 80) }
  return campos.filter(c => c.k in x).map(c => {
    if (c.ver === false && c.t === 'area') return c.r
    const c2 = { ...c, ver: undefined, valor: undefined }
    return `${c.rf || c.r}: de ${t(cadMostra({ ...c2, valor: c.valor }, d))} para ${t(cadMostra(c2, x))}`
  })
}
async function aptGravar(tipo, d, x, campos = APT_CAMPOS[tipo]) {
  const g = APT_TIPO[tipo], linha = tipo === 'pontos' ? cadLugarGeom(x, aptOnde(d)) : { ...x }
  if (tipo === 'gabaritos') for (const k of ['campos', 'campos_identidade']) if (typeof linha[k] === 'string') linha[k] = JSON.parse(linha[k])
  if (!d) return cadTabela(g.tabela, null, tipo === 'sondas' ? linha : { ativo: true, ...linha })
  const r = await reautenticar({ motivo: `mudar ${g.este}`, mudancas: aptMudancas(campos, d, x) })
  if (!r) return { desistiu: true }
  const { error } = await db.rpc(g.funcao, { p_id: d.id, p_campos: linha, p_justificativa: r.justificativa })
  if (error && /REAUTH_NECESSARIA/.test(error.message)) { reautenticarEsquecer(); return { error: 'a confirmação da senha venceu. Salve de novo.' } }
  return { id: d.id, error: cadErro(error) }
}
function aptForm(tipo, d, mais = {}) {
  const g = APT_TIPO[tipo], a = g.fem ? 'a' : 'o', Um = g.um[0].toUpperCase() + g.um.slice(1)
  if (tipo === 'gabaritos' && !APT.labs.some(l => l.ativo)) { toast('Cadastre primeiro o laboratório.', 'warning'); APT.abas.ir('labs'); return }
  cadAbrir({ T: APT.T[tipo], titulo: d ? `Editar ${a} ${g.um}` : g.novo, campos: tipo === 'sondas' ? pmoCampos(APT_CAMPOS.sondas, null, d) : APT_CAMPOS[tipo], d, pref: g.pref, janela: g.janela, certo: `${Um} ${d ? 'atualizad' : 'cadastrad'}${a}.`, gravar: x => aptGravar(tipo, d, x), fim: aptCarregar,
    ligar: raiz => { if (tipo === 'pontos') cadMapaLugar(raiz, 'o ponto de coleta') }, ...mais })
}
async function aptAcao(tipo, acao, d, botao) {
  if (tipo === 'sondas' && pmoAcao(acao, d, APT.T.sondas, aptCarregar)) return
  const T = APT.T[tipo], mudar = async (x, campos, certo) => { if (await imtGravar(botao, () => aptGravar(tipo, d, x, campos), certo)) aptCarregar(d.id) }
  if (acao === 'editar') aptForm(tipo, d)
  else if (acao === 'ligar') mudar({ ativo: !d.ativo }, [{ k: 'ativo', r: 'Em uso', t: 'sim' }], d.ativo ? 'Fora de uso.' : 'Em uso de novo.')
  else if (acao === 'situacao') mudar({ status: botao.dataset.para }, [APT_CAMPOS.sondas.find(c => c.k === 'status')], 'Situação atualizada.')
  else if (acao === 'conferir') {
    // a anotação antiga conta de onde veio a coordenada: a nova entra embaixo dela
    const campos = [...cadLugar(aptOnde), { ...APT_OBS_LUGAR, r: 'Como foi conferido', obr: true, valor: () => '', ph: 'GPS no local, em 20/08/2026, por…' }]
    cadAbrir({ T, titulo: 'Lugar conferido em campo', campos, d, pref: 'cf', rotulo: 'Registrar', certo: 'Lugar conferido.', fim: aptCarregar, ligar: raiz => cadMapaLugar(raiz, 'o ponto de coleta'),
      gravar: x => aptGravar('pontos', d, { ...x, coordenada_conferida: true, coordenada_observacao: [d.coordenada_observacao, x.coordenada_observacao].filter(Boolean).join('\n') }) })
  }
  else if (acao === 'ver-gabarito') { if (await APT.abas.ir('gabaritos')) APT.T.gabaritos.abrir(botao.dataset.id) }
  else if (acao === 'gabarito') { if (await APT.abas.ir('gabaritos')) aptForm('gabaritos', null, { campos: aptCopia({ laboratorio_id: d.id }) }) }
  else if (acao === 'versao') aptForm('gabaritos', null, { titulo: 'Nova versão do gabarito', campos: aptCopia({ ...d, versao: Math.max(...aptGabaritos(d.laboratorio_id).map(g => g.versao)) + 1 }), certo: 'Versão cadastrada. Confira num laudo e tire a antiga de uso.' })
}
// Formulário de gabarito novo já preenchido com o que se sabe
const aptCopia = g => APT_CAMPOS.gabaritos.map(c => g[c.k] === undefined ? c : { ...c, novo: c.valor ? c.valor(g) : g[c.k] })
