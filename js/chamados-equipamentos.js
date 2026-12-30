// Chamados de TI — equipamentos (aba da TI). Prefixo che. Ficha técnica: configuração, onde está e o que já foi consertado.
// O bem que está no Patrimônio é lido de lá pelo banco; aqui a TI só muda a parte técnica dele.

const CHE_TIPO = typeof CHM_TIPO !== 'undefined' ? CHM_TIPO : require('./chamados.js').CHM_TIPO   // o require é dos testes, fora do navegador
const CHE_ESTADO = { em_uso: { rotulo: 'Em uso', nivel: 'neutro' }, reserva: { rotulo: 'Guardado, pronto para usar', nivel: 'info' }, conserto: { rotulo: 'Em conserto', nivel: 'alerta' }, fora: { rotulo: 'Fora de uso', nivel: 'neutro' } }
const CHE_TECNICO = { processador: 'Processador', memoria: 'Memória', disco: 'Disco', sistema: 'Sistema', nome_rede: 'Nome na rede' }
const CHE_VEZ = {
  aberto: { rotulo: 'Com chamado aberto', curto: 'Chamado', urgente: true }, conserto: { rotulo: 'Em conserto', curto: 'Conserto' }, plaqueta: { rotulo: 'Falta a plaqueta', curto: 'Sem plaqueta' },
  onde: { rotulo: 'Falta dizer onde está', curto: 'Sem lugar' }, ok: { rotulo: 'Em ordem', curto: 'Em ordem' }, fora: { rotulo: 'Fora de uso', curto: 'Fora' },
}
const cheVez = e => e.abertos ? 'aberto' : e.estado === 'fora' ? 'fora' : e.estado === 'conserto' ? 'conserto' : !e.tombamento ? 'plaqueta' : !e.setor && !e.pessoa && !e.local ? 'onde' : 'ok'
const cheOnde = e => [e.pessoa, e.setor, e.local].filter(Boolean).join(' · ')
const cheDef = () => ({
  campos: {
    vez: { titulo: 'Situação', opcoes: CHE_VEZ, valor: cheVez },
    tipo: { titulo: 'Tipo', opcoes: Object.fromEntries(Object.entries(CHE_TIPO).map(([k, rotulo]) => [k, { rotulo }])), valor: e => e.tipo },
    cadastro: { titulo: 'Cadastro', opcoes: { patrimonio: { rotulo: 'No Patrimônio' }, ti: { rotulo: 'Só na TI' } }, valor: e => e.bem_id ? 'patrimonio' : 'ti' },
    setor: { titulo: 'Setor', todos: 'Todos os setores', valor: e => e.setor, nome: e => e.setor, sem: 'Sem setor' },
    garantia: { titulo: 'Garantia', opcoes: { acabando: { rotulo: 'Acaba em até 60 dias' }, vale: { rotulo: 'Na garantia' }, vencida: { rotulo: 'Vencida' } }, valor: e => (chmGarantia(e.garantia_ate) || {}).id || '' },
  },
  marcas: { livre: { rotulo: 'Livres para entregar', vale: e => !!e.livre } },
  texto: e => [e.descricao, e.marca, e.modelo, e.serie, e.tombamento, e.codigo, e.pessoa, e.setor, e.local].filter(Boolean).join(' '),
  antiga: e => cheVez(e) === 'fora',
  ordenar: l => [...l].sort((a, b) => chmEquipNome(a).localeCompare(chmEquipNome(b), 'pt-BR') || String(a.tombamento).localeCompare(String(b.tombamento))),
})

// ── Planilha (pura) ─────────────────────────────────────────────────
const CHE_COLUNAS = {
  tombamento: { rotulo: 'Plaqueta (tombamento)', nomes: /tombamento|^(n|no|num|numero|nr)? ?(de |do )?(tombo|plaqueta|patrimonio|patrimonial|chapa)$|registro patrimonial|^plaqueta|^tombo/ },
  descricao: { rotulo: 'O que é (descrição)', nomes: /^descricao|^(bem|material|item|equipamento|produto|denominacao|especificacao)( |$)|^nome do (bem|item)/ },
  marca: { rotulo: 'Marca', nomes: /^marca|^fabricante/ }, modelo: { rotulo: 'Modelo', nomes: /^modelo/ }, serie: { rotulo: 'Número de série', nomes: /serie|serial/ },
  setor: { rotulo: 'Setor', nomes: /^(setor|lotacao|departamento|unidade|orgao|centro de custo)/ }, local: { rotulo: 'Lugar', nomes: /^(local|localizacao|sala|endereco|predio)/ }, pessoa: { rotulo: 'Com quem está', nomes: /^(responsavel|detentor|usuario|servidor|guardiao|carga)/ },
}
const cheNorm = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
function cheCelula(v) {
  if (v == null) return ''
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  if (typeof v === 'object') return v.richText ? v.richText.map(t => t.text).join('').trim() : cheCelula(v.result ?? v.text ?? '')
  return String(v).trim()
}
// Em que linha está o cabeçalho e que coluna é cada campo. Devolve null quando não parece uma lista de bens.
function cheColunas(linhas) {
  let melhor = null
  linhas.slice(0, 40).forEach((l, i) => {
    const mapa = {}, usadas = new Set()
    for (const [k, c] of Object.entries(CHE_COLUNAS)) { const n = l.findIndex((v, x) => !usadas.has(x) && c.nomes.test(cheNorm(v))); if (n >= 0) { mapa[k] = n; usadas.add(n) } }
    const n = Object.keys(mapa).length
    if (n >= 2 && (!melhor || n > melhor.n)) melhor = { n, cabeca: i, mapa }
  })
  return melhor && { cabeca: melhor.cabeca, mapa: melhor.mapa }
}
// As linhas no formato do banco. A mesma plaqueta duas vezes na planilha entra uma vez.
function cheLinhas(linhas, cabeca, mapa) {
  const vistas = new Set(), l = []
  let repetidas = 0
  linhas.slice(cabeca + 1).forEach((r, i) => {
    const x = { n: cabeca + 2 + i }
    for (const [k, c] of Object.entries(mapa)) if (c >= 0 && r[c]) x[k] = String(r[c]).slice(0, 300)
    if (Object.keys(x).length === 1) return
    const chave = String(x.tombamento || x.serie || '').replace(/[^a-z0-9]/gi, '').replace(/^0+/, '').toUpperCase()
    if (chave && vistas.has(chave)) { repetidas++; return }
    if (chave) vistas.add(chave)
    l.push(x)
  })
  return { linhas: l, repetidas }
}
function cheCsv(texto) {
  const t = texto.replace(/^\ufeff/, ''), primeira = t.split(/\r?\n/, 1)[0], sep = [';', '\t', ','].sort((a, b) => primeira.split(b).length - primeira.split(a).length)[0], linhas = [[]]
  let campo = '', aspas = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (aspas) { if (c === '"' && t[i + 1] === '"') { campo += c; i++ } else if (c === '"') aspas = false; else campo += c }
    else if (c === '"' && !campo) aspas = true
    else if (c === sep) { linhas[linhas.length - 1].push(campo.trim()); campo = '' }
    else if (c === '\n') { linhas[linhas.length - 1].push(campo.trim()); campo = ''; linhas.push([]) }
    else if (c !== '\r') campo += c
  }
  linhas[linhas.length - 1].push(campo.trim())
  return linhas.filter(l => l.some(Boolean))
}
if (typeof module !== 'undefined') module.exports = { CHE_TIPO, cheVez, cheDef, cheColunas, cheLinhas, cheCsv, cheCelula }

// ── Tela ────────────────────────────────────────────────────────────
const CHE = { d: null, tela: null, velho: false, pedido: '' }
function cheCriar() {
  CHE.tela = imtCriar({
    id: 'chel', ficha: 'che-ficha', el: document.getElementById('chm-equipamentos'), acoes: document.getElementById('chm-acoes'), chave: 'siguc_ti_equip_tela', eu: () => CHM.eu,
    def: cheDef(), lista: () => CHE.d ? CHE.d.equipamentos : [], fichaLarga: true, vaziaInteira: true, agrupar: { vez: 'Situação', tipo: 'Tipo', setor: 'Setor' },
    textos: {
      lista: 'Lista de equipamentos', buscar: 'Buscar plaqueta, pessoa ou modelo…', buscarRotulo: 'Buscar equipamento', detalhe: 'Equipamento', todos: 'Todos', semFiltro: 'Nenhum equipamento com esses filtros.', escolha: 'Escolha um equipamento na lista.', detalheVazio: '',
      naoAchou: 'Este equipamento não está mais no cadastro.', antigas: (n, aberto) => aberto ? 'Esconder os que estão fora de uso' : `Mostrar ${n === 1 ? 'o que está fora de uso' : `os ${n} fora de uso`}`, vazia: () => 'Nenhum equipamento cadastrado. Traga a planilha de bens ou cadastre o primeiro.',
    },
    topoAcoes: estreita => estreita ? `${qrScannerSuportado() ? `<button type="button" class="imt-cab-b" data-che="qr" aria-label="Ler o QR Code">${bico('qr')}</button>` : ''}<button type="button" class="imt-cab-b" data-che="planilha" aria-label="Trazer planilha">${bico('upload')}</button><button type="button" class="imt-cab-b" data-che="novo" aria-label="Cadastrar equipamento">${bico('plus')}</button>`
      : `${qrScannerSuportado() ? `<button type="button" class="btn btn-secondary" data-che="qr">${bico('qr')} Ler QR Code</button>` : ''}<button type="button" class="btn btn-secondary" data-che="etiquetas">${bico('printer')} Etiquetas</button><button type="button" class="btn btn-secondary" data-che="planilha">${bico('upload')} Trazer planilha</button><button type="button" class="btn btn-primary" data-che="novo">${bico('plus')} Cadastrar equipamento</button>`,
    linha: e => ({ nome: chmEquipNome(e), titulo: chmEquipNome(e), meta: esc([chmMaiuscula(chmEquipNum(e)), e.setor].filter(Boolean).join(' · ')), sit: e.conserto ? CHE_ESTADO.conserto.rotulo : e.abertos ? `${e.abertos} ${e.abertos === 1 ? 'chamado aberto' : 'chamados abertos'}` : CHE_ESTADO[e.estado].rotulo, nivel: e.abertos ? 'alerta' : CHE_ESTADO[e.estado].nivel, extra: esc(e.pessoa || e.local || '') }),
    buscar: id => chmRpc('chamado_equipamento', { p_id: id }), cabeca: e => e.codigo || chmMaiuscula(chmEquipNum(e)), topo: cheTopo, corpo: cheCorpo, passo: chePasso, acao: cheAcao, clique: cheClique, aoAbrir: id => imtEndereco({ item: id }), aoFechar: () => imtEndereco({ item: '' }),
  })
}
async function cheCarregar(item) {
  const { data, error } = await chmRpc('chamado_equipamentos')
  if (error) { CHE.tela.erro(`Os equipamentos não carregaram: ${esc(error.message)}`); return }
  CHE.d = data; CHE.velho = false
  if (item && data.equipamentos.some(e => e.id === item && cheVez(e) === 'fora')) CHE.tela.filtro.todas = true
  if (document.getElementById('chel')) { CHE.tela.pintar(); if (item) await CHE.tela.abrir(item, { manter: true }) } else CHE.tela.desenhar(item)
}
function cheAbrirAba() {
  const item = CHE.pedido
  CHE.pedido = ''
  if (!CHE.d || CHE.velho) cheCarregar(item); else if (item) CHE.tela.abrir(item)
}
// Da ficha do chamado para a do equipamento
async function cheVer(id) { CHE.pedido = id; if (!(await CHM.abas.ir('equipamentos'))) CHE.pedido = '' }

const cheTopo = e => `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(chmEquipNome(e))}</h4><p class="imt-meta">${esc([CHE_TIPO[e.tipo], chmEquipNum(e), e.serie ? `série ${e.serie}` : ''].filter(Boolean).join(' · '))}</p><p class="imt-det-sit"><span class="imt-${CHE_ESTADO[e.estado].nivel}">${CHE_ESTADO[e.estado].rotulo}</span>${cheOnde(e) ? ` · ${esc(cheOnde(e))}` : ''}</p></header>`
const cheAbertos = e => e.chamados.filter(c => !['encerrado', 'cancelado', 'resolvido'].includes(c.situacao))
function chePasso(e) {
  const a = cheAbertos(e), v = cheVez({ ...e, abertos: 0 })
  if (e.conserto) return { texto: chmConserto(e.conserto), acao: 'voltou', rotulo: 'Registrar a volta' }
  if (a.length) return { texto: `${a.length === 1 ? 'Há um chamado aberto' : `Há ${a.length} chamados abertos`} para este equipamento.`, acao: 'ver-chamado', rotulo: 'Ver o chamado' }
  if (v === 'plaqueta') return e.bem_id ? { texto: 'Está no Patrimônio, ainda sem o número do Estado. Quando ele chegar lá, aparece aqui.' } : { texto: 'Falta a plaqueta. É por ela que se acha o equipamento e se evita cadastrar duas vezes.', acao: 'editar', rotulo: 'Completar o cadastro' }
  return v === 'onde' ? { texto: 'Falta dizer onde ele está ou com quem.', acao: 'editar', rotulo: 'Completar o cadastro' } : null
}
function cheCorpo(e) {
  const chamados = e.chamados.map(c => `<li><span><button type="button" class="imt-link chm-lk" data-che-chamado="${esc(c.id)}">${esc(c.titulo)}</button><span class="imt-meta">${esc(c.codigo)} · ${esc(CHM_SITUACAO[c.situacao].rotulo)} · ${esc(chmQuando(c.criado_em))}</span>${c.solucao ? `<span class="chm-solucao">${esc(c.solucao)}</span>` : ''}</span></li>`).join('')
  return `<div class="imt-resto">${chvConsertosHTML(e)}${imtSec(`Chamados deste equipamento (${e.chamados.length})`, chamados ? `<ul class="cad-itens">${chamados}</ul>` : '<p class="imt-nota imt-nota-1">Nenhum até agora.</p>')}${e.observacao ? imtSec('Observação', `<p class="chm-fala">${esc(e.observacao)}</p>`) : ''}</div>
  <div class="imt-lado">${imtSec('Configuração', imtDl(Object.entries(CHE_TECNICO).map(([k, r]) => [r, esc(e.tecnico[k] || '')])) || '<p class="imt-nota imt-nota-1">Ainda não informada.</p>')}
    ${imtSec('Onde está', imtDl([['Com quem', esc(e.pessoa || '')], ['Setor', esc(e.setor || '')], ['Lugar', esc(e.local || '')]]) || '<p class="imt-nota imt-nota-1">Não informado.</p>')}
    ${imtSec('Cadastro', imtDl([['Plaqueta', esc(e.tombamento || '')], ['Marca', esc(e.marca || '')], ['Modelo', esc(e.modelo || '')], ['Série', esc(e.serie || '')], ['Garantia', chvGarantiaHTML(e.garantia_ate)], ['No Patrimônio', e.bem_id ? esc(e.codigo) : 'Ainda não']]))}
    ${chvDadosHTML(e)}
    ${imtSec('Mais opções', `<div class="imt-docs chm-opcoes">${[['editar', 'edit', 'Editar'], ['etiqueta', 'qr', 'Etiqueta com QR'], ['abrir', 'plus', 'Abrir chamado para ele'], ...(e.bem_id ? [] : [['tirar', 'trash', 'Tirar do cadastro']])].map(([a, i, r]) => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${a}">${bico(i)} ${r}</button>`).join('')}</div>`)}
    ${chmHistoricoHTML(e.historico)}</div>`
}
async function cheChamado(id) { if (await CHM.abas.ir('chamados')) { chmComEncerrados(id); CHM.tela.pintar(); CHM.tela.abrir(id) } }
function cheClique(ev) {
  const t = ev.target.closest('[data-che],[data-che-chamado]')
  if (!t) return
  if (t.dataset.cheChamado) cheChamado(t.dataset.cheChamado)
  else if (t.dataset.che === 'novo') cheNovo()
  else if (t.dataset.che === 'planilha') chePlanilha()
  else if (t.dataset.che === 'qr') cheLerQr()
  else if (t.dataset.che === 'etiquetas') cheEtiquetas(CHE.tela.grupos.flatMap(g => g.itens).filter((e, i, l) => l.findIndex(x => x.id === e.id) === i))
}
// Aponta a câmera para o adesivo e abre a ficha. Vale o adesivo da TI e o do Patrimônio.
async function cheLerQr() {
  const lido = await chmLerQr()
  if (!lido) return
  const { data, error } = await chmRpc('chamado_equipamento_achar', { p_numero: lido })
  if (error) { toast(error.message, 'error'); return }
  if (!data) { sigucAviso({ titulo: 'Não achei este equipamento', texto: 'O código não está no cadastro da TI. Se o adesivo é do Patrimônio, confira se o bem é de informática.' }); return }
  if (await CHE.tela.podeDescartar()) cheCarregar(data.id)
}
// O adesivo da TI: quem ler com a câmera do celular pede ajuda sem precisar de conta (pages/chamado-qr.html)
function cheEtiquetas(l) {
  if (!l.length) { toast('Nenhum equipamento com estes filtros.', 'warning'); return }
  const base = location.origin + location.pathname.replace(/[^/]*$/, 'chamado-qr.html')
  etbJanela({ modulo: 'chamados', nota: `${l.length === 1 ? '' : `${l.length} etiquetas, com os filtros da tela. `}Quem apontar a câmera do celular pede ajuda para este equipamento, mesmo sem conta. A etiqueta não diz com quem ele está.`,
    itens: () => l.map(e => ({ url: `${base}?e=${e.qr}`, codigo: e.tombamento ? `Nº ${e.tombamento}` : e.codigo || e.qr, nome: chmEquipNome(e), frase: 'Precisa de ajuda da TI? Aponte a câmera do celular.', convite: true })) })
}

// ── Cadastrar e editar ──
function cheCampos(e = {}, fixo) {
  const v = k => esc(e[k] || ''), campo = (id, rot, max) => `<div>${imtRot(id, rot, true)}<input id="${id}" class="form-control" maxlength="${max}" value="${v(id.slice(4))}" autocomplete="off"></div>`
  const sel = (id, l, atual) => `<select id="${id}" class="form-control">${l.map(([k, r]) => `<option value="${esc(k)}"${k === (atual || '') ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select>`
  const setores = CHE.d.setores, outra = !e.pessoa_id && e.pessoa
  return `<div class="cad-grade">
    <div>${imtRot('che-tipo', 'Tipo')}${sel('che-tipo', Object.entries(CHE_TIPO), e.tipo || 'computador')}</div><div>${imtRot('che-estado', 'Situação')}${sel('che-estado', fixo ? [['em_uso', 'A do Patrimônio'], ['fora', CHE_ESTADO.fora.rotulo]] : Object.entries(CHE_ESTADO).filter(([k]) => k !== 'conserto' || e.estado_ti === k).map(([k, x]) => [k, x.rotulo]), e.estado_ti || 'em_uso')}</div>
    ${fixo ? '<p class="cad-largo imt-nota">Nome, marca, série, plaqueta, garantia, setor e responsável vêm do Patrimônio e se mudam lá.</p>' : `<div class="cad-largo">${imtRot('che-descricao', 'O que é')}<input id="che-descricao" class="form-control" maxlength="200" value="${v('descricao')}" placeholder="Ex.: Computador Dell" autocomplete="off"></div>
    ${campo('che-tombamento', 'Plaqueta (tombamento)', 40)}${campo('che-serie', 'Número de série', 80)}${campo('che-marca', 'Marca', 80)}${campo('che-modelo', 'Modelo', 120)}
    <div>${imtRot('che-garantia_ate', 'Garantia até', true)}<input id="che-garantia_ate" type="date" class="form-control" value="${v('garantia_ate')}"></div>
    <h3 class="cad-sec cad-largo">Onde está</h3><div>${imtRot('che-pessoa', 'Com quem', true)}${sel('che-pessoa', [['', 'Ninguém em especial'], ...CHE.d.pessoas.map(p => [p.id, p.nome]), ...(e.pessoa_id && !CHE.d.pessoas.some(p => p.id === e.pessoa_id) ? [[e.pessoa_id, e.pessoa]] : []), ['outra', 'Pessoa sem conta no Sigabio…']], outra ? 'outra' : e.pessoa_id)}
      <input id="che-pessoa_nome" class="form-control chm-abaixo" maxlength="120" value="${outra ? v('pessoa') : ''}" placeholder="Nome da pessoa" aria-label="Nome da pessoa"${outra ? '' : ' hidden'}></div>
    <div>${imtRot('che-setor', 'Setor', true)}${sel('che-setor', [['', 'Não informado'], ...setores.map(s => [s.id, `${s.sigla} · ${s.nome}`]), ...(e.setor_id && !setores.some(s => s.id === e.setor_id) ? [[e.setor_id, e.setor]] : [])], e.setor_id)}</div>
    <div class="cad-largo">${imtRot('che-local', 'Lugar', true)}<input id="che-local" class="form-control" maxlength="120" value="${v('local')}" placeholder="Sala, andar ou unidade" autocomplete="off"></div>`}
    <h3 class="cad-sec cad-largo" id="che-config">Configuração</h3>${Object.entries(CHE_TECNICO).map(([k, r]) => `<div>${imtRot('che-t-' + k, r, true)}<input id="che-t-${k}" class="form-control" maxlength="80" value="${esc((e.tecnico || {})[k] || '')}" autocomplete="off"></div>`).join('')}
    <div class="cad-largo">${imtRot('che-observacao', 'Observação', true)}<textarea id="che-observacao" class="form-control" rows="2" maxlength="1000">${v('observacao')}</textarea></div></div>`
}
function cheLigarCampos(r) { const s = r.querySelector('#che-pessoa'), n = r.querySelector('#che-pessoa_nome'); if (s) s.addEventListener('change', () => { n.hidden = s.value !== 'outra'; if (!n.hidden) n.focus() }) }
function cheLer(r) {
  const v = k => (r.querySelector('#che-' + k) || {}).value, outra = v('pessoa') === 'outra'
  return { tipo: v('tipo'), estado: v('estado'), descricao: v('descricao'), tombamento: v('tombamento'), serie: v('serie'), marca: v('marca'), modelo: v('modelo'), garantia_ate: v('garantia_ate'), local: v('local'), setor_id: v('setor') || null, pessoa_id: outra ? null : v('pessoa') || null, pessoa_nome: outra ? v('pessoa_nome') : null,
    tecnico: Object.fromEntries(Object.keys(CHE_TECNICO).map(k => [k, v('t-' + k)])), observacao: v('observacao') }
}
// pre: { tombamento, chamado, setor } = cadastrado de dentro de um chamado, já sai ligado a ele
async function cheNovo(pre = {}) {
  if (!CHE.d) { const { data, error } = await chmRpc('chamado_equipamentos'); if (error) { toast('O cadastro não abriu: ' + error.message, 'error'); return } CHE.d = data; CHE.velho = true }
  const setor = CHE.d.setores.find(s => s.sigla === pre.setor), j = imtJanela('Cadastrar equipamento', cheCampos({ tombamento: pre.tombamento, setor_id: setor && setor.id }), pre.chamado ? 'Cadastrar e ligar' : 'Cadastrar', 620)
  cheLigarCampos(j.el)
  let id
  j.ok.addEventListener('click', async () => {
    if (!(await imtGravar(j.ok, async () => { const r = await chmRpc('chamado_equipamento_salvar', { p: { ...cheLer(j.el), ...(pre.chamado ? { chamado: pre.chamado } : {}) }, p_versao: null }); id = r.data; return r }, pre.chamado ? 'Cadastrado e ligado ao chamado.' : 'Equipamento cadastrado.'))) return
    j.fechar()
    if (pre.chamado) { CHE.velho = true; chmReler(pre.chamado) } else { CHE.tela.filtrar({}); cheCarregar(id) }
  })
}
// Mudou o equipamento e talvez o chamado dele
function cheMudou(id) { CHM.velho = true; cheCarregar(id); chmAtualizar() }
async function cheAcao(a, e) {
  if (a === 'voltou') { chvVoltouForm(CHE.tela, [e], () => cheMudou(e.id)); return }
  if (a === 'dados') { chvDadosForm(CHE.tela, e, () => cheMudou(e.id)); return }
  if (a === 'ver-chamado') { cheChamado(cheAbertos(e)[0].id); return }
  if (a === 'abrir') { chmAbrir({ equipamento: e }); return }
  if (a === 'etiqueta') { cheEtiquetas([e]); return }
  if (a === 'editar') {
    const j = CHE.tela.formulario('Editar o equipamento', cheCampos(e, !!e.bem_id), 'Salvar')
    cheLigarCampos(j.el)
    j.ok.addEventListener('click', async () => { if (await imtGravar(j.ok, () => chmRpc('chamado_equipamento_salvar', { p: { ...cheLer(j.el), id: e.id }, p_versao: e.versao }), 'Salvo.')) { j.fechar(); cheCarregar(e.id) } })
    return
  }
  const j = CHE.tela.formulario('Tirar do cadastro', `<p class="imt-nota">Use quando o cadastro foi feito por engano ou em dobro. Se o equipamento quebrou de vez, mude a situação para "Fora de uso".</p>${imtRot('che-motivo', 'Por que está tirando')}<textarea id="che-motivo" class="form-control" rows="2" maxlength="500"></textarea>`, 'Tirar', true)
  j.ok.addEventListener('click', async () => { if (await imtGravar(j.ok, () => chmRpc('chamado_equipamento_tirar', { p_id: e.id, p_motivo: j.el.querySelector('#che-motivo').value }), 'Tirado do cadastro.')) { j.fechar(); CHE.tela.sel = CHE.tela.det = CHE.tela.detId = null; imtEndereco({ item: '' }); CHE.tela.fechar(true); cheCarregar() } })
}

// ── Trazer planilha: escolhe o arquivo, confere as colunas, vê o que vai acontecer e só então grava ──
function _cheExcel() {
  return window.ExcelJS ? Promise.resolve(window.ExcelJS) : new Promise((ok, falha) => { const s = document.createElement('script'); s.src = '../js/vendor/exceljs-4.4.0.bare.min.js'; s.onload = () => ok(window.ExcelJS); s.onerror = () => falha(new Error('O leitor de planilhas não carregou. Tente de novo.')); document.head.append(s) })
}
// Devolve as abas da planilha, cada uma como lista de linhas
async function cheAbrirArquivo(arq) {
  const ext = chmExt(arq.name), buf = await arq.arrayBuffer()
  if (ext === 'csv' || ext === 'txt') {
    let t
    try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf) } catch (_) { t = new TextDecoder('windows-1252').decode(buf) }   // o Excel em português grava assim
    return [cheCsv(t)]
  }
  if (ext !== 'xlsx') throw new Error('Abra a planilha no Excel e salve como .xlsx ou .csv. Este formato não é lido aqui.')
  const lib = await _cheExcel(), wb = new lib.Workbook()
  try { await wb.xlsx.load(buf) } catch (_) { throw new Error('Não consegui abrir este arquivo. Salve de novo no Excel, como .xlsx, e tente outra vez.') }
  return wb.worksheets.map(w => { const l = []; w.eachRow({ includeEmpty: true }, r => l.push(Array.from(r.values).slice(1).map(cheCelula))); return l })
}
const CHE_LOTE = 500
async function cheEnviar(linhas, gravar, outros) {
  const t = { novos: 0, completados: 0, iguais: 0, fora: 0, problemas: [], setores_sem: [] }
  for (let i = 0; i < linhas.length; i += CHE_LOTE) {
    const { data, error } = await chmRpc('chamado_equipamentos_importar', { p_linhas: linhas.slice(i, i + CHE_LOTE), p_gravar: gravar, p_outros: outros })
    if (error) throw Object.assign(new Error(error.message), { ate: i })
    for (const k of ['novos', 'completados', 'iguais', 'fora']) t[k] += data[k]
    t.problemas.push(...data.problemas); t.setores_sem = [...new Set([...t.setores_sem, ...data.setores_sem])]
  }
  return t
}
function chePlanilha() {
  const j = imtJanela('Trazer planilha de bens', `<p class="imt-nota imt-nota-1">Serve a planilha que o sistema de patrimônio do Estado exporta, em .xlsx ou .csv. Entram os itens de informática. O que já está cadastrado só recebe o que falta: nada do que a TI escreveu é trocado.</p>
    <label class="btn btn-secondary">${bico('upload')} Escolher arquivo<input type="file" id="che-arq" class="imt-so-leitor" accept=".xlsx,.csv,.txt"></label><div id="che-res" role="status"></div>`, 'Cadastrar', 600)
  const res = j.el.querySelector('#che-res'), arq = j.el.querySelector('#che-arq')
  let abas = [], aba = 0, achou = null, outros = false, vez = 0, linhas = []
  j.ok.disabled = true
  const conferir = async () => {
    const minha = ++vez, onde = j.el.querySelector('#che-conta')
    j.ok.disabled = true
    if (!(achou.mapa.descricao >= 0) || !(achou.mapa.tombamento >= 0 || achou.mapa.serie >= 0)) { onde.innerHTML = '<p class="imt-nota imt-erro">Escolha a coluna da descrição e a da plaqueta ou da série.</p>'; return }
    const r = cheLinhas(abas[aba], achou.cabeca, achou.mapa)
    linhas = r.linhas
    onde.innerHTML = `<p class="imt-nota">Conferindo ${linhas.length} linhas…</p>`
    try {
      const t = await cheEnviar(linhas, false, outros), n = t.novos + t.completados, q = (k, um, varios) => `<li><b>${k}</b> ${k === 1 ? um : varios}</li>`
      if (minha !== vez) return
      onde.innerHTML = `<ul class="che-conta">${q(t.novos, 'equipamento novo', 'equipamentos novos')}${q(t.completados, 'já cadastrado, que recebe o que falta', 'já cadastrados, que recebem o que falta')}${q(t.iguais, 'já cadastrado, sem nada a mudar', 'já cadastrados, sem nada a mudar')}${r.repetidas ? q(r.repetidas, 'linha repetida na planilha', 'linhas repetidas na planilha') : ''}${t.fora ? q(t.fora, 'não parece de informática e fica de fora', 'não parecem de informática e ficam de fora') : ''}</ul>
        ${t.fora || outros ? `<label class="imt-check"><input type="checkbox" id="che-outros"${outros ? ' checked' : ''}> Trazer também o que não parece de informática</label>` : ''}
        ${t.problemas.length ? `<details class="chm-mais"><summary>${bico('chevron-right')}${t.problemas.length === 1 ? '1 linha não entra' : `${t.problemas.length} linhas não entram`}</summary><ul class="che-probs">${t.problemas.slice(0, 50).map(p => `<li>Linha ${p.n}: ${esc(p.motivo)}</li>`).join('')}${t.problemas.length > 50 ? `<li>e mais ${t.problemas.length - 50}</li>` : ''}</ul></details>` : ''}
        ${t.setores_sem.length ? `<p class="mesa-nota">Setores que não estão na Estrutura Organizacional, guardados como lugar: ${esc(t.setores_sem.slice(0, 8).join(', '))}${t.setores_sem.length > 8 ? ` e mais ${t.setores_sem.length - 8}` : ''}.</p>` : ''}`
      j.ok.disabled = !n; j.ok.textContent = n ? `Cadastrar ${n}` : 'Nada a cadastrar'
    } catch (e) { if (minha === vez) onde.innerHTML = `<p class="imt-nota imt-erro">Não deu para conferir: ${esc(e.message)}</p>` }
  }
  const desenhar = nome => {
    const cab = abas[aba][achou.cabeca] || []
    res.innerHTML = `<p class="che-arquivo">${bico('file-text')} ${esc(nome)}</p><details class="chm-mais"><summary>${bico('chevron-right')}Colunas que vou usar</summary><div class="cad-grade">${Object.entries(CHE_COLUNAS).map(([k, c]) => `<div>${imtRot('che-c-' + k, c.rotulo)}<select id="che-c-${k}" class="form-control" data-c="${k}"><option value="-1">Não tem</option>${cab.map((t, i) => t ? `<option value="${i}"${achou.mapa[k] === i ? ' selected' : ''}>${esc(t)}</option>` : '').join('')}</select></div>`).join('')}</div></details><div id="che-conta"></div>`
    conferir()
  }
  arq.addEventListener('change', async () => {
    const f = arq.files[0]
    arq.value = ''
    if (!f) return
    vez++; j.ok.disabled = true; j.ok.textContent = 'Cadastrar'
    res.innerHTML = '<p class="imt-nota">Lendo a planilha…</p>'
    try {
      abas = await cheAbrirArquivo(f)
      const l = abas.map(cheColunas)
      aba = l.reduce((m, x, i) => x && (!l[m] || Object.keys(x.mapa).length > Object.keys(l[m].mapa).length) ? i : m, 0)
      achou = l[aba]
      if (!achou) throw new Error('Não achei uma lista de bens nesta planilha. Ela precisa de uma linha com os nomes das colunas, como Tombamento e Descrição.')
      outros = false
      desenhar(f.name)
    } catch (e) { res.innerHTML = `<p class="imt-nota imt-erro">${esc(e.message)}</p>` }
  })
  res.addEventListener('change', ev => {
    if (ev.target.dataset.c) { achou.mapa[ev.target.dataset.c] = +ev.target.value; conferir() }
    else if (ev.target.id === 'che-outros') { outros = ev.target.checked; conferir() }
  })
  j.ok.addEventListener('click', async () => {
    if (await imtGravar(j.ok, async () => { try { await cheEnviar(linhas, true, outros); return {} } catch (e) { return { error: { message: `${e.message}${e.ate ? ` As primeiras ${e.ate} linhas entraram; pode enviar a mesma planilha de novo.` : ''}` } } } }, 'Planilha cadastrada.')) { j.fechar(); cheCarregar() }
  })
}
