// Administrar Biomonitor: monitores e acesso ao app, grupos, praias, berçários, temporadas, espécies, alertas e limites. Prefixo bam.
// Listas e fichas na peça comum (js/cadastro.js); mapa das praias em js/admin-biomonitor-mapa.js.

const BAM = { grupos: [], monitores: [], praias: [], temporadas: [], programas: [], ucs: [], bercarios: [], especies: [], alertas: [], limites: [], tp: [], login: {}, T: {}, abas: null, eu: null, gestor: false }

const BAM_AREA = { dentro_uc: 'Dentro de UC', terra_indigena: 'Terra Indígena', area_municipal: 'Área municipal', margem_livre: 'Margem livre', outro: 'Outro' }
const BAM_FUNCAO = { monitor: 'Monitor de campo', coordenador: 'Coordenador', auxiliar: 'Auxiliar' }
const BAM_SITUACAO = { ativo: 'Ativo', afastado: 'Afastado', encerrado: 'Encerrado' }
const BAM_BERCARIO = { tanque_fibra: 'Tanque de fibra', piscina_alvenaria: 'Piscina de alvenaria', viveiro: 'Viveiro', outro: 'Outro' }
const BAM_TEMPORADA = { em_andamento: { rotulo: 'Em andamento' }, planejada: { rotulo: 'Planejadas' }, encerrada: { rotulo: 'Encerradas' }, arquivada: { rotulo: 'Arquivadas' } }
const BAM_TEMPORADA_UMA = { em_andamento: 'Em andamento', planejada: 'Planejada', encerrada: 'Encerrada', arquivada: 'Arquivada' }
const BAM_SEVERIDADE = { critica: { rotulo: 'Crítica', urgente: true }, alta: { rotulo: 'Alta' }, media: { rotulo: 'Média' }, baixa: { rotulo: 'Baixa' } }
const BAM_NIVEL = { critica: 'erro', alta: 'alerta', media: 'neutro', baixa: 'neutro' }
const BAM_ALERTA = { aberto: { rotulo: 'Abertos', urgente: true }, ciente: { rotulo: 'Já vistos', dica: 'Falta resolver' }, resolvido: { rotulo: 'Resolvidos' }, descartado: { rotulo: 'Descartados' } }
const BAM_MONITOR = {
  sem:       { rotulo: 'Sem acesso ao app', curto: 'Sem acesso', dica: 'Não conseguem registrar em campo', urgente: true },
  diverge:   { rotulo: 'Login com outro e-mail', curto: 'Outro e-mail', dica: 'Com o e-mail do cadastro, não entram' },
  ok:        { rotulo: 'Em atividade', curto: 'Ativos' },
  parado:    { rotulo: 'Afastados' },
  encerrado: { rotulo: 'Encerrados' },
}
const BAM_ATIVO = { sim: { rotulo: 'Em uso' }, nao: { rotulo: 'Desativados' } }
const BAM_ESPECIE = (typeof bioEspNomes === 'function' ? bioEspNomes : m => m)({ tartaruga: 'Tartaruga', tracaja: 'Tracajá', cabecudo: 'Cabeçudo', pitiU: 'Iaçá', cupido: 'Cupido', jabuti_pe_elefante: 'Jabuti-pé-de-elefante', jabuti_piranga: 'Jabuti-piranga', mucua: 'Muçuã', outro: 'Outro' })

// ── Regras ──────────────────────────────────────────────────────────
const bamDe = (l, id) => BAM[l].find(x => x.id === id) || {}
const bamOnde = x => x.tipo_localizacao && x.tipo_localizacao !== 'dentro_uc' ? x.localizacao_referencia || BAM_AREA[x.tipo_localizacao] : bamDe('ucs', x.uc_id).nome || 'Sem local'
const bamDoGrupo = id => BAM.monitores.filter(m => m.grupo_id === id && m.status === 'ativo')
const bamAtual = programa => BAM.temporadas.find(t => t.programa_id === programa && t.is_atual) || BAM.temporadas.filter(t => t.programa_id === programa).sort((a, b) => b.ano_base - a.ano_base)[0]
const bamPeriodo = t => t ? `${t.nome}, de ${formatData(t.data_inicio)} a ${formatData(t.data_fim)}` : ''
function bamVezMonitor(m) {
  if (m.status !== 'ativo') return m.status === 'encerrado' ? 'encerrado' : 'parado'
  return !m.usuario_id ? 'sem' : (BAM.login[m.id] || {}).divergente ? 'diverge' : 'ok'
}
const bamVezGrupo = g => !g.ativo ? 'nao' : bamDoGrupo(g.id).length ? 'sim' : 'vazio'
const bamVezPraia = p => !p.ativa ? 'nao' : p.area_geojson ? 'sim' : 'mapa'
const bamPassou = t => t.status === 'em_andamento' && t.data_fim < imtDia()
const bamAberto = a => ['aberto', 'ciente'].includes(a.status)
const bamPrograma = { titulo: 'Programa', valor: x => x.programa_id, nome: x => bamDe('programas', x.programa_id).nome || 'Sem programa', todos: 'Todos' }

const bamDefs = {
  monitores: {
    campos: { vez: { titulo: 'O que fazer', valor: bamVezMonitor, opcoes: BAM_MONITOR }, grupo: { titulo: 'Grupo', valor: m => m.grupo_id, nome: m => bamDe('grupos', m.grupo_id).nome || 'Sem grupo', todos: 'Todos' }, funcao: { titulo: 'Função', valor: m => m.funcao, opcoes: Object.fromEntries(cadPares(BAM_FUNCAO).map(([k, r]) => [k, { rotulo: r }])) } },
    texto: m => [m.nome_completo, m.cpf, m.email, (BAM.login[m.id] || {}).email_login, bamDe('grupos', m.grupo_id).nome].join(' '),
  },
  grupos: {
    campos: { vez: { titulo: 'Situação', valor: bamVezGrupo, opcoes: { vazio: { rotulo: 'Sem monitor', dica: 'Ninguém para ir a campo', urgente: true }, ...BAM_ATIVO } }, programa: bamPrograma },
    texto: g => [g.nome, bamOnde(g), g.coordenador_nome].join(' '),
  },
  praias: {
    campos: { vez: { titulo: 'Situação', valor: bamVezPraia, opcoes: { mapa: { rotulo: 'Falta desenhar no mapa', curto: 'Sem desenho', dica: 'O app não avisa quem está na praia', urgente: true }, sim: { rotulo: 'Em uso' }, nao: { rotulo: 'Desativadas' } } }, onde: { titulo: 'Onde fica', valor: bamOnde, nome: bamOnde, todos: 'Todos' }, programa: bamPrograma },
    marcas: { berco: { rotulo: 'Recebe ninhos de outras', vale: p => p.experimental } },
    texto: p => [p.nome, p.codigo, p.sigla, p.comunidade, p.rio, p.municipio, bamOnde(p)].join(' '),
  },
  bercarios: {
    campos: { ativo: { titulo: 'Situação', valor: b => b.status ? 'sim' : 'nao', opcoes: BAM_ATIVO }, uc: { titulo: 'UC', valor: b => b.uc_id, nome: b => bamDe('ucs', b.uc_id).nome || '—', sem: 'Fora de UC', todos: 'Todas' } },
    texto: b => [b.nome, b.codigo, b.localizacao_descricao, bamDe('ucs', b.uc_id).nome].join(' '),
  },
  temporadas: { campos: { status: { titulo: 'Situação', valor: t => t.status, opcoes: BAM_TEMPORADA }, programa: bamPrograma }, texto: t => `${t.nome} ${t.ano_base}` },
  especies: { campos: { ativo: { titulo: 'Situação', valor: e => e.ativo ? 'sim' : 'nao', opcoes: { sim: { rotulo: 'Aparecem no app' }, nao: { rotulo: 'Desativadas' } } } }, texto: e => [e.nome_popular, e.nome_cientifico, e.sigla_placa].join(' '), ordenar: l => [...l].sort((a, b) => a.ordem - b.ordem) },
  alertas: {
    campos: { status: { titulo: 'Situação', valor: a => a.status, opcoes: BAM_ALERTA }, severidade: { titulo: 'Gravidade', valor: a => a.severidade, opcoes: BAM_SEVERIDADE }, praia: { titulo: 'Praia', valor: a => a.praia_id, nome: a => a.praia_nome || '—', sem: 'Sem praia', todos: 'Todas' } },
    texto: a => [a.titulo, a.faixa, a.praia_nome, a.grupo_nome, a.numero_ninho].join(' '), antiga: a => !bamAberto(a),
    ordenar: l => [...l].sort((a, b) => Object.keys(BAM_SEVERIDADE).indexOf(a.severidade) - Object.keys(BAM_SEVERIDADE).indexOf(b.severidade) || String(b.criado_em).localeCompare(a.criado_em)),
  },
  limites: { campos: { tipo: { titulo: 'Vale para', valor: l => l.especie ? 'uma' : 'todas', opcoes: { todas: { rotulo: 'Todas as espécies' }, uma: { rotulo: 'Só uma espécie' } } } }, texto: l => bamLimite(l) },
}
const bamLimite = l => l.especie ? BAM_ESPECIE[l.especie] || l.especie : 'Padrão'

// ── Campos dos cadastros ────────────────────────────────────────────
const bamOps = (l, r = 'nome') => () => BAM[l].map(x => [x.id, x[r]])
const bamOpUCs = () => BAM.ucs.map(u => [u.id, u.sigla ? `${u.nome} (${u.sigla})` : u.nome])
const bamDentro = v => v === 'dentro_uc'
const BAM_LOCAL = [
  { k: 'tipo_localizacao', r: 'Tipo de área', t: 'escolha', ops: cadPares(BAM_AREA), novo: 'dentro_uc' },
  { k: 'uc_id', r: 'Unidade de Conservação', t: 'escolha', obr: true, vazio: 'Escolha…', ops: bamOpUCs, se: ['tipo_localizacao', bamDentro], largo: true, ver: false },
  { k: 'localizacao_referencia', r: 'Onde fica', obr: true, se: ['tipo_localizacao', v => !bamDentro(v)], largo: true, ver: false, ph: 'Ex.: Rio Juruá, km 120, Comunidade Boa Vista' },
]
const BAM_PROGRAMA = { k: 'programa_id', r: 'Programa', t: 'escolha', obr: true, vazio: 'Escolha…', ops: bamOps('programas') }
const bamDepois = k => (v, d) => v && d[k] && v < d[k] ? 'O fim vem antes do início.' : ''
const BAM_QUEM = 'Quem é', BAM_TRAB = 'Trabalho', BAM_CONT = 'Contato'
// A lista e o formulário leem as mesmas colunas: a consulta é montada daqui (bamCarregar)
const BAM_CAMPOS_MONITOR = [
  { sec: BAM_QUEM, k: 'nome_completo', r: 'Nome completo', obr: true, largo: true, ver: false },
  { sec: BAM_QUEM, k: 'cpf', r: 'CPF', obr: true, ph: '000.000.000-00' },
  { sec: BAM_QUEM, k: 'rg', r: 'RG' },
  { sec: BAM_QUEM, k: 'data_nascimento', r: 'Data de nascimento', t: 'data' },
  { sec: BAM_QUEM, k: 'sexo', r: 'Sexo', t: 'escolha', vazio: 'Não informado', ops: [['M', 'Masculino'], ['F', 'Feminino'], ['O', 'Outro']] },
  { sec: BAM_TRAB, k: 'grupo_id', r: 'Grupo', t: 'escolha', obr: true, vazio: 'Escolha…', ops: bamOps('grupos'), largo: true },
  { sec: BAM_TRAB, k: 'funcao', r: 'Função', t: 'escolha', ops: cadPares(BAM_FUNCAO), novo: 'monitor', dica: 'Coordenador também recebe os alertas do grupo.' },
  { sec: BAM_TRAB, k: 'status', r: 'Situação', t: 'escolha', ops: cadPares(BAM_SITUACAO), novo: 'ativo' },
  { sec: BAM_TRAB, k: 'data_inicio', r: 'Início', t: 'data', obr: true },
  { sec: BAM_TRAB, k: 'data_fim', r: 'Encerramento', t: 'data', confere: bamDepois('data_inicio') },
  { sec: BAM_CONT, k: 'telefone', r: 'Telefone', t: 'tel' },
  { sec: BAM_CONT, k: 'email', r: 'E-mail', t: 'email', dica: d => d && d.usuario_id ? 'Mudar aqui não muda o e-mail com que a pessoa entra no app.' : '' },
  { sec: BAM_CONT, k: 'municipio_residencia', r: 'Município' },
  { sec: BAM_CONT, k: 'comunidade', r: 'Comunidade' },
  { sec: BAM_CONT, k: 'observacoes', r: 'Observações', t: 'area' },
]
const BAM_CAMPOS_GRUPO = [
  { k: 'nome', r: 'Nome do grupo', obr: true, largo: true, ver: false },
  BAM_PROGRAMA, ...BAM_LOCAL,
  { k: 'coordenador_nome', r: 'Coordenador técnico' },
  { k: 'coordenador_contato', r: 'Contato', ph: 'E-mail ou telefone' },
  { k: 'observacoes', r: 'Observações', t: 'area' },
  { k: 'ativo', r: 'Grupo em uso', t: 'sim', novo: true, largo: true, ver: false },
]
const BAM_CAMPOS_PRAIA = [
  { k: 'nome', r: 'Nome', obr: true, ver: false },
  { k: 'codigo', r: 'Código', obr: true, ph: 'AC-RESEX-AJ-2026-001' },
  { k: 'sigla', r: 'Sigla', ph: 'AQ', dica: 'Entra no número do ninho: AQ-TR-001.', maiusculas: true, confere: v => v && v.length > 10 ? 'A sigla tem no máximo 10 letras.' : '' },
  BAM_PROGRAMA, ...BAM_LOCAL,
  { k: 'municipio', r: 'Município' },
  { k: 'comunidade', r: 'Comunidade' },
  { k: 'rio', r: 'Rio' },
  { k: 'monitor_responsavel_id', r: 'Monitor responsável', t: 'escolha', vazio: 'Nenhum', ops: bamOps('monitores', 'nome_completo') },
  { k: 'observacoes', r: 'Observações', t: 'area' },
  { k: 'experimental', r: 'Recebe ninhos de outras praias (experimental ou berçário)', rf: 'Recebe ninhos de outras', t: 'sim', novo: false, largo: true },
  { k: 'ativa', r: 'Praia em uso', t: 'sim', novo: true, largo: true, ver: false },
]
const BAM_CAMPOS_BERCARIO = [
  { k: 'nome', r: 'Nome', obr: true, ph: 'Ex.: Berçário 1', ver: false },
  { k: 'tipo', r: 'Tipo', t: 'escolha', ops: cadPares(BAM_BERCARIO), novo: 'tanque_fibra' },
  { k: 'capacidade_max', r: 'Cabem quantos filhotes', t: 'numero', min: 1, passo: 1 },
  { k: 'uc_id', r: 'Unidade de Conservação', t: 'escolha', vazio: 'Nenhuma: fica fora de UC', ops: bamOpUCs },
  { k: 'localizacao_descricao', r: 'Onde fica', largo: true },
  { k: 'responsavel_id', r: 'Responsável', t: 'escolha', vazio: 'Nenhum', ops: bamOps('monitores', 'nome_completo'), largo: true },
  { k: 'observacoes', r: 'Observações', t: 'area' },
  { k: 'status', r: 'Berçário em uso', t: 'sim', novo: true, largo: true, ver: false },
]
const BAM_CAMPOS_TEMPORADA = [
  { k: 'nome', r: 'Nome', obr: true, ph: 'Ex.: Quelônios 2026/2027', largo: true, ver: false },
  BAM_PROGRAMA,
  { k: 'ano_base', r: 'Ano', t: 'numero', obr: true, min: 2020, max: 2100, passo: 1, novo: () => new Date().getFullYear(), ver: t => esc(t.ano_base) },
  { k: 'data_inicio', r: 'Início', t: 'data', obr: true },
  { k: 'data_fim', r: 'Fim', t: 'data', obr: true, confere: bamDepois('data_inicio') },
  { so: 'editar', k: 'status', r: 'Situação', t: 'escolha', ops: cadPares(BAM_TEMPORADA_UMA), ver: false, dica: 'Para começar ou terminar uma temporada, use os botões Ativar e Encerrar da ficha.' },
  { k: 'observacoes', r: 'Observações', t: 'area' },
  { so: 'novo', k: 'clonar', r: 'Levar as mesmas praias da temporada anterior', t: 'sim', novo: true, largo: true },
  { so: 'novo', k: 'ativar', r: 'Ativar agora', t: 'sim', novo: false, largo: true, dica: 'A temporada atual é encerrada e deixa de aceitar ninhos novos.' },
]
const BAM_CAMPOS_ESPECIE = [
  { k: 'nome_popular', r: 'Nome popular', obr: true, ver: false },
  { k: 'nome_cientifico', r: 'Nome científico' },
  { k: 'sigla_placa', r: 'Sigla no número do ninho', ph: 'TR', maiusculas: true, confere: v => v && v.length > 4 ? 'A sigla tem no máximo 4 letras.' : '' },
  { k: 'ordem', r: 'Posição na lista', t: 'numero', min: 1, max: 99, passo: 1, novo: 99, dica: 'Número menor aparece antes.' },
  { so: 'novo', k: 'codigo', r: 'Código', obr: true, ph: 'tracaja', dica: 'Precisa existir antes no banco de dados. Peça à equipe do sistema.' },
]
const BAM_CAMPOS_LIMITE = [
  ['temp_letal_min', 'Frio que mata: abaixo de', '°C'], ['temp_macho_max', 'Só machos até', '°C'], ['temp_pivotal', 'Metade macho, metade fêmea', '°C'], ['temp_femea_min', 'Só fêmeas a partir de', '°C'], ['temp_critico_max', 'Calor crítico a partir de', '°C'],
  ['umidade_min_pct', 'Umidade mínima', '%'], ['umidade_max_pct', 'Umidade máxima', '%'], ['dist_rio_min_m', 'Distância mínima do rio', 'm'], ['incubacao_dias_max', 'Incubação máxima', 'dias'], ['friagem_temp_ar_min', 'Friagem: ar abaixo de', '°C'],
].map(([k, r, un]) => ({ k, r: `${r} (${un})`, rf: r, un, t: 'numero', obr: true }))

// ── Início ──────────────────────────────────────────────────────────
async function bamIniciar() {
  const eu = BAM.eu = await cadEntrar(['super_admin', 'gestor', 'tecnico'])
  if (!eu) return
  if (typeof bioEspCarregar === 'function') await bioEspCarregar(db)
  BAM.gestor = eu.perfil !== 'tecnico'   // espécies e limites: o banco só aceita de gestor e Super Admin
  cadMontar(gerarLayout('Administrar Biomonitor', 'admin-biomonitor'), imtAbasHTML('bam', 'O que ver', [
    { id: 'monitores', rotulo: 'Monitores', icone: 'users' }, { id: 'grupos', rotulo: 'Grupos', icone: 'layers' }, { id: 'praias', rotulo: 'Praias', icone: 'pin' }, { id: 'mapa', rotulo: 'Mapa', icone: 'map' }, { id: 'bercarios', rotulo: 'Berçários', icone: 'home' },
    { id: 'temporadas', rotulo: 'Temporadas', icone: 'clock' }, { id: 'especies', rotulo: 'Espécies', icone: 'egg' }, { id: 'alertas', rotulo: 'Alertas', icone: 'bell' }, { id: 'limites', rotulo: 'Limites', icone: 'sliders' }]))
  const T = BAM.T, onde = id => document.getElementById('bam-' + id), acoes = onde('acoes'), comum = (id, x) => cadTela({ acoes, eu: eu.id, id: 'bam' + id, el: onde(id), chave: `siguc_bioadmin_${id}_tela`, def: bamDefs[id], lista: () => BAM[id], ...x })
  T.monitores = comum('monitores', { um: 'monitor', varios: 'monitores', buscar: 'Buscar nome, CPF ou grupo…', agrupar: { vez: 'O que fazer', grupo: 'Grupo' }, novo: { rotulo: 'Novo monitor', abrir: () => bamMonitorForm() },
    pe: () => { const n = bamSemAcesso().length; return n ? `<div class="imt-pe-texto"><p>${n === 1 ? '1 monitor ativo está' : `${n} monitores ativos estão`} sem acesso ao app.</p><button type="button" class="btn btn-sm btn-secondary" data-bam-todos>${bico('key')} Criar ${n === 1 ? 'o acesso' : 'todos os acessos'}</button></div>` : '' },
    linha: m => { const q = bamVezMonitor(m), i = BAM.login[m.id] || {}; return { titulo: m.nome_completo, meta: esc([bamDe('grupos', m.grupo_id).nome, BAM_FUNCAO[m.funcao]].filter(Boolean).join(' · ')), sit: { sem: 'Sem acesso ao app', diverge: 'Login com outro e-mail', ok: 'Com acesso', parado: 'Afastado', encerrado: 'Encerrado' }[q], nivel: { sem: 'erro', diverge: 'alerta' }[q] || 'neutro', extra: esc(q === 'sem' || q === 'encerrado' ? '' : i.ultimo_acesso ? `entrou em ${formatData(imtDia(new Date(i.ultimo_acesso)))}` : m.usuario_id ? 'nunca entrou' : '') } },
    titulo: m => m.nome_completo, sub: m => esc([BAM_FUNCAO[m.funcao], bamDe('grupos', m.grupo_id).nome].filter(Boolean).join(' · ')),
    sit: m => ({ sem: ['Sem acesso ao app', 'erro'], diverge: ['Entra com outro e-mail', 'alerta'], ok: ['Em atividade', 'feito'], parado: ['Afastado', 'alerta'], encerrado: ['Encerrado', 'neutro'] })[bamVezMonitor(m)], passo: bamMonitorPasso, corpo: bamMonitorCorpo, acao: bamMonitorAcao, clique: ev => { if (ev.target.closest('[data-bam-todos]')) bamTodosAcessos() } })
  T.grupos = comum('grupos', { um: 'grupo', varios: 'grupos', buscar: 'Buscar grupo, lugar ou coordenador…', agrupar: { vez: 'Situação' }, novo: { rotulo: 'Novo grupo', abrir: () => bamGrupoForm() },
    linha: g => { const n = bamDoGrupo(g.id).length; return { titulo: g.nome, meta: esc(bamOnde(g)), sit: !g.ativo ? 'Desativado' : n ? imtQtd(n, 'monitor', 'monitores') : 'Sem monitor', nivel: g.ativo && !n ? 'erro' : 'neutro', extra: esc(bamDe('programas', g.programa_id).nome || '') } },
    titulo: g => g.nome, sub: g => esc(bamOnde(g)), sit: g => ({ vazio: ['Sem monitor ativo', 'erro'], sim: ['Em uso', 'feito'], nao: ['Desativado', 'neutro'] })[bamVezGrupo(g)],
    passo: g => bamVezGrupo(g) === 'vazio' ? { texto: 'Cadastre quem vai a campo por este grupo.', acao: 'monitor', rotulo: 'Cadastrar monitor' } : null,
    corpo: g => cadFicha(BAM_CAMPOS_GRUPO, g, { titulo: 'Grupo', mais: { Grupo: [['Temporada', esc(bamPeriodo(bamAtual(g.programa_id)))]] }, botoes: cadBtn('editar', 'Editar') })
      + imtSec('Monitores', cadLinhas(bamDoGrupo(g.id).map(m => [esc(m.nome_completo), esc(BAM_FUNCAO[m.funcao] || m.funcao), cadBtn('ver', 'Abrir', ` data-id="${esc(m.id)}" aria-label="Abrir ${esc(m.nome_completo)}"`)]), 'Nenhum monitor ativo.')),
    acao: (a, g, b) => { if (a === 'editar') bamGrupoForm(g); else if (a === 'ver') bamIr('monitores', b.dataset.id); else bamMonitorForm(null, g.id) } })
  T.praias = comum('praias', { um: 'praia', varios: 'praias', fem: true, buscar: 'Buscar praia, código, rio ou comunidade…', agrupar: { vez: 'Situação', onde: 'Onde fica' }, novo: { rotulo: 'Nova praia', abrir: () => bamPraiaForm() },
    linha: p => ({ titulo: p.nome, meta: esc([p.sigla || p.codigo, bamOnde(p)].filter(Boolean).join(' · ')), sit: { mapa: 'Falta desenhar', sim: imtQtd(p.ninhos_total || 0, 'ninho', 'ninhos'), nao: 'Desativada' }[bamVezPraia(p)], nivel: bamVezPraia(p) === 'mapa' ? 'erro' : 'neutro', extra: esc([p.experimental && 'Recebe ninhos', p.area_ha && formatNum(p.area_ha, 1) + ' ha'].filter(Boolean).join(' · ')) }),
    titulo: p => p.nome, sub: p => esc(bamOnde(p)), sit: p => ({ mapa: ['Falta desenhar no mapa', 'erro'], sim: ['Em uso', 'feito'], nao: ['Desativada', 'neutro'] })[bamVezPraia(p)],
    passo: p => bamVezPraia(p) === 'mapa' ? { texto: 'Sem o desenho, o app não sabe quando o monitor está nesta praia.', acao: 'desenhar', rotulo: 'Desenhar no mapa' } : null, corpo: bamPraiaCorpo, acao: bamPraiaAcao })
  T.bercarios = comum('bercarios', { um: 'berçário', varios: 'berçários', buscar: 'Buscar berçário…', agrupar: { ativo: 'Situação', uc: 'UC' }, novo: { rotulo: 'Novo berçário', abrir: () => bamBercarioForm() },
    linha: b => ({ titulo: b.nome, meta: esc([b.codigo, bamDe('ucs', b.uc_id).nome].filter(Boolean).join(' · ')), sit: BAM_BERCARIO[b.tipo] || b.tipo, extra: b.capacidade_max ? `cabem ${formatNum(b.capacidade_max)}` : '' }),
    cabeca: b => b.codigo || 'Berçário', titulo: b => b.nome, sub: b => esc(bamDe('ucs', b.uc_id).nome || b.localizacao_descricao || ''), sit: b => b.status ? ['Em uso', 'feito'] : ['Desativado', 'neutro'],
    corpo: b => cadFicha(BAM_CAMPOS_BERCARIO, b, { titulo: 'Berçário', botoes: cadBtn('editar', 'Editar') + cadBtn('placa', 'Baixar a placa') + cadLink(`biomonitor-bercarios.html?item=${b.id}`, 'Ver os filhotes') }), acao: (a, b) => a === 'placa' ? bamPlaca(b) : bamBercarioForm(b) })
  T.temporadas = comum('temporadas', { um: 'temporada', varios: 'temporadas', fem: true, buscar: 'Buscar temporada…', agrupar: { status: 'Situação' }, novo: { rotulo: 'Nova temporada', abrir: () => bamTemporadaForm() },
    linha: t => ({ titulo: t.nome, meta: esc(bamDe('programas', t.programa_id).nome || ''), sit: bamPassou(t) ? 'Passou da data' : t.is_atual ? 'Vale agora' : `${formatData(t.data_inicio)} a ${formatData(t.data_fim)}`, nivel: bamPassou(t) ? 'alerta' : t.is_atual ? 'feito' : 'neutro', extra: imtQtd(BAM.tp.filter(x => x.temporada_id === t.id).length, 'praia', 'praias') }),
    titulo: t => t.nome, sub: t => esc(bamDe('programas', t.programa_id).nome || ''), sit: t => bamPassou(t) ? ['Passou da data de fim', 'alerta'] : t.is_atual ? ['Vale agora no app', 'feito'] : [BAM_TEMPORADA_UMA[t.status] || t.status, 'neutro'], passo: bamTemporadaPasso, corpo: bamTemporadaCorpo, acao: bamTemporadaAcao })
  T.especies = comum('especies', { um: 'espécie', varios: 'espécies', fem: true, buscar: 'Buscar espécie…', agrupar: { ativo: 'Situação' }, novo: BAM.gestor ? { rotulo: 'Nova espécie', abrir: () => bamEspecieForm() } : null,
    pe: () => `<div class="imt-pe-texto"><p>É a lista que o monitor vê ao registrar um ninho. ${BAM.gestor ? 'Desative a que não ocorre na região: os ninhos antigos continuam com o nome certo.' : 'Só gestor muda esta lista.'}</p></div>`,
    linha: e => ({ titulo: e.nome_popular, meta: `<i>${esc(e.nome_cientifico || '')}</i>`, sit: e.ativo ? `Sigla ${e.sigla_placa || '—'}` : 'Desativada' }), titulo: e => e.nome_popular, sub: e => `<i>${esc(e.nome_cientifico || '')}</i>`, sit: e => e.ativo ? ['Aparece no app', 'feito'] : ['Desativada: não aparece no app', 'neutro'],
    corpo: e => cadFicha(BAM_CAMPOS_ESPECIE, e, { titulo: 'Espécie', botoes: BAM.gestor ? cadBtn('editar', 'Editar') + cadBtn('ligar', e.ativo ? 'Desativar' : 'Ativar') : '' }), acao: bamEspecieAcao })
  T.alertas = comum('alertas', { um: 'alerta', varios: 'alertas', buscar: 'Buscar alerta, praia ou ninho…', agrupar: { status: 'Situação', praia: 'Praia' }, vazia: 'Nenhum alerta. O sistema avisa quando a temperatura, a umidade ou a predação de um ninho sai do normal.',
    antigas: (n, on) => on ? 'Esconder os já tratados' : `Mostrar ${imtQtd(n, 'já tratado', 'já tratados')}`,
    linha: a => ({ titulo: a.titulo, meta: esc([a.praia_nome, a.grupo_nome].filter(Boolean).join(' · ')), sit: (BAM_SEVERIDADE[a.severidade] || {}).rotulo || a.severidade, nivel: bamAberto(a) ? BAM_NIVEL[a.severidade] : 'neutro', extra: esc(formatData(imtDia(new Date(a.criado_em)))) }),
    titulo: a => a.titulo, sub: a => esc([a.praia_nome, a.grupo_nome].filter(Boolean).join(' · ')), sit: a => bamAberto(a) ? [`Gravidade ${((BAM_SEVERIDADE[a.severidade] || {}).rotulo || a.severidade).toLowerCase()}${a.status === 'ciente' ? ', já visto' : ''}`, BAM_NIVEL[a.severidade] || 'neutro'] : [{ resolvido: 'Resolvido', descartado: 'Descartado' }[a.status], 'feito'],
    passo: a => bamAberto(a) ? { texto: a.providencia || 'Confira o ninho e registre o que foi feito.', acao: 'resolvido', rotulo: 'Resolver' } : null,
    corpo: a => imtSec('O que aconteceu', imtDl([['Aviso', esc(a.mensagem || a.faixa || '')], ['Medido', esc(a.valor_texto || (a.valor_num != null ? formatNum(a.valor_num, 1) : ''))], ['Ninho', esc(a.numero_ninho || '')], ['Quando', esc(imtDataHora(a.criado_em))], ['Tratado por', esc(a.resolvido_em ? `${a.resolvido_por_nome || '—'}, em ${imtDataHora(a.resolvido_em)}` : '')], ['Anotação', esc(a.observacao || '')], ['Referência', esc(a.referencia || '')]])
      + (bamAberto(a) ? `<div class="imt-docs">${a.status === 'aberto' ? cadBtn('ciente', 'Marcar como visto') : ''}${cadBtn('descartado', 'Descartar')}</div>` : '')), acao: bamAlertaAcao })
  T.limites = comum('limites', { um: 'limite', varios: 'limites', buscar: 'Buscar espécie…', agrupar: { tipo: 'Vale para' }, pe: () => `<div class="imt-pe-texto"><p>São os números que fazem o sistema gerar um alerta. ${BAM.gestor ? 'Mude só com base em estudo da espécie.' : 'Só gestor muda.'}</p></div>`,
    linha: l => ({ titulo: bamLimite(l), meta: esc(l.especie ? '' : 'Vale para as espécies sem limite próprio'), sit: `Pivotal ${formatNum(l.temp_pivotal, 1)} °C`, extra: esc(`crítico a partir de ${formatNum(l.temp_critico_max, 1)} °C`) }),
    titulo: bamLimite, sub: l => esc(l.nome_referencia || ''), corpo: l => cadFicha(BAM_CAMPOS_LIMITE, l, { titulo: 'Limites', mais: { Limites: [['Referência', esc(l.referencia || '')]] }, botoes: BAM.gestor ? cadBtn('editar', 'Editar') : '' }),
    acao: (_, l) => cadAbrir({ T: T.limites, titulo: `Limites: ${bamLimite(l)}`, campos: BAM_CAMPOS_LIMITE, d: l, pref: 'li', certo: 'Limites atualizados.', gravar: d => cadTabela('parametros_incubacao_quelonios', l, d), fim: bamCarregar }) })
  BAM.abas = cadAbas(T, { mapa: () => bamMapaGeral() })
  onde('mapa').innerHTML = BAM_MAPA_HTML
  const { ver, item } = imtLerEndereco()
  await BAM.abas.ir(ver)
  await bamCarregar(item)
}
async function bamIr(aba, item) { if (await BAM.abas.ir(aba) && BAM.T[aba]) BAM.T[aba].abrir(item) }

async function bamCarregar(item) {
  const [gr, mo, pr, te, pg, uc, be, es, al, li, tp, lg, tr] = await Promise.all([
    db.from('grupos_biomonitor').select('*').order('nome'),
    db.from('monitores_biodiversidade').select(['id', 'usuario_id', ...BAM_CAMPOS_MONITOR.map(c => c.k)].join(',')).order('nome_completo'),
    db.from('vw_praias_biomonitor').select('*').order('nome'),
    db.from('temporadas_biomonitor').select('*').order('ano_base', { ascending: false }),
    db.from('programas_biomonitoramento').select('id,nome').order('nome'),
    db.from('unidades_conservacao').select('id,nome,sigla').order('nome'),
    db.from('bercarios').select('*').order('nome'),
    db.from('especies_quelonio_catalogo').select('*').order('ordem'),
    imtTudo(() => db.from('vw_alertas_quelonios').select('*').order('criado_em', { ascending: false }).order('id')),
    db.from('parametros_incubacao_quelonios').select('*').order('especie', { nullsFirst: true }),
    imtTudo(() => db.from('temporada_praias').select('id,temporada_id,praia_id,meta_ninhos').order('id')),
    db.rpc('bio_monitores_login_info'),
    imtTudo(() => db.from('vw_transferencias_praia').select('praia_origem_id,praia_destino_id').order('praia_origem_id')),
  ])
  cadFalhas([[mo, 'Os monitores'], [gr, 'Os grupos'], [pr, 'As praias'], [be, 'Os berçários'], [te, 'As temporadas'], [tp, 'As praias das temporadas'], [es, 'As espécies'], [al, 'Os alertas'], [li, 'Os limites'], [lg, 'Os logins'], [pg, 'Os programas'], [uc, 'As UCs']])
  const d = r => r.data || []
  Object.assign(BAM, { grupos: d(gr), monitores: d(mo), praias: d(pr), temporadas: d(te), programas: d(pg), ucs: d(uc), bercarios: d(be), especies: d(es), alertas: d(al), limites: d(li), tp: d(tp), transf: d(tr), login: Object.fromEntries(d(lg).map(i => [i.monitor_id, i])) })
  // a mesma lista é a fonte dos nomes em todas as telas (js/biomonitor-especies.js)
  if (!es.error && typeof bioEspDefinir === 'function') bioEspDefinir(BAM.especies)
  const abertos = BAM.alertas.filter(a => a.status === 'aberto').length, sem = bamSemAcesso().length, n = (l, f) => BAM[l].filter(f).length
  document.getElementById('bam-frase').textContent = [imtQtd(n('monitores', m => m.status === 'ativo'), 'monitor ativo', 'monitores ativos'), sem && `${sem} sem acesso ao app`, imtQtd(n('praias', p => p.ativa), 'praia', 'praias'), abertos && imtQtd(abertos, 'alerta aberto', 'alertas abertos')].filter(Boolean).join(' · ')
  imtContar('bam-n-monitores', sem + n('monitores', m => bamVezMonitor(m) === 'diverge'), 'Sem acesso ou com outro e-mail'); imtContar('bam-n-grupos', n('grupos', g => bamVezGrupo(g) === 'vazio'), 'Sem monitor')
  imtContar('bam-n-praias', n('praias', p => bamVezPraia(p) === 'mapa'), 'Sem desenho no mapa'); imtContar('bam-n-alertas', abertos, 'Abertos'); imtContar('bam-n-temporadas', n('temporadas', bamPassou), 'Passou da data de fim')
  for (const [k, T] of Object.entries(BAM.T)) T.desenhar(BAM.abas.atual === k ? item : undefined)
  if (BAM.abas.atual === 'mapa') bamMapaGeral()
}
const bamSemAcesso = () => BAM.monitores.filter(m => m.status === 'ativo' && !m.usuario_id)
function bamFeito(r, certo, item) { if (r.error) { toast('Não foi salvo: ' + (r.error.message || r.error), 'error'); return } toast(certo, 'success'); bamCarregar(item) }

// ── Monitores ───────────────────────────────────────────────────────
function bamMonitorPasso(m) {
  const q = bamVezMonitor(m), i = BAM.login[m.id] || {}
  if (q === 'sem') return { texto: 'Sem acesso, esta pessoa não registra nada em campo.', acao: 'acesso', rotulo: 'Criar o acesso ao app' }
  if (q === 'diverge') return { texto: `Esta pessoa entra com ${i.email_login}, mas o cadastro mostra ${i.email_cadastro || 'outro e-mail'}. Se tentar o do cadastro, o app diz que ela não está em nenhum grupo.`, acao: 'email', rotulo: 'Pôr no cadastro o e-mail do login' }
  return null
}
function bamMonitorCorpo(m) {
  const i = BAM.login[m.id] || {}
  return cadFicha(BAM_CAMPOS_MONITOR, m, { titulo: BAM_QUEM, botoes: cadBtn('editar', 'Editar'), mais: { [BAM_TRAB]: [['Login no app', esc(i.email_login || (m.usuario_id ? 'Com acesso' : 'Sem acesso'))], ['Último acesso', esc(i.ultimo_acesso ? imtDataHora(i.ultimo_acesso) : m.usuario_id ? 'Nunca entrou' : '')]] } })
}
function bamMonitorForm(m, grupo) {
  const campos = grupo ? BAM_CAMPOS_MONITOR.map(c => c.k === 'grupo_id' ? { ...c, novo: grupo } : c) : BAM_CAMPOS_MONITOR
  cadAbrir({ T: BAM.T.monitores, titulo: m ? 'Editar o cadastro' : 'Novo monitor', campos, d: m, pref: 'mo', janela: 720, certo: m ? 'Cadastro atualizado.' : 'Monitor cadastrado. Falta criar o acesso ao app.', gravar: d => cadTabela('monitores_biodiversidade', m, d),
    fim: async id => { if (!m && BAM.abas.atual !== 'monitores') await BAM.abas.ir('monitores'); bamCarregar(id) } })
}
async function bamMonitorAcao(acao, m) {
  if (acao === 'editar') bamMonitorForm(m)
  else if (acao === 'email') bamFeito(await cadTabela('monitores_biodiversidade', m, { email: BAM.login[m.id].email_login }), 'E-mail do cadastro corrigido.', m.id)
  else if (acao === 'acesso') {
    let cred
    cadAbrir({ T: BAM.T.monitores, dentro: true, pref: 'mo', titulo: 'Criar o acesso ao app', rotulo: 'Criar o acesso', certo: 'Acesso criado.', campos: [
      { k: 'email', r: 'E-mail para entrar', t: 'email', obr: true, novo: m.email },
      { k: 'senha_temp', r: 'Senha provisória', dica: 'Em branco, o sistema cria uma.', confere: v => v && v.length < 6 ? 'A senha provisória precisa de 6 letras ou números.' : '' }],
      gravar: async d => { cred = await cadServidor('gerar-login-monitor', { monitor_id: m.id, ...d }); return cred.error ? cred : {} }, fim: () => { cadAcessos([{ ...cred, login: cred.email }]); bamCarregar(m.id) } })
  }
}
async function bamTodosAcessos() {
  const n = bamSemAcesso().length
  if (!(await sigucConfirmar({ titulo: 'Criar acesso ao app', texto: `${n === 1 ? '1 monitor vai' : `${n} monitores vão`} receber acesso, com senha provisória criada pelo sistema. Quem não tem e-mail no cadastro fica de fora.`, ok: 'Criar' }))) return
  const r = await cadServidor('gerar-login-monitor', { lote: true })
  if (r.error) { toast('Os acessos não foram criados: ' + r.error.message, 'error'); return }
  cadAcessos((r.resultados || []).map(x => ({ ...x, login: x.email })), r.erros || [])
  bamCarregar()
}

// ── Grupos, praias e berçários ──────────────────────────────────────
function bamGrupoForm(g) { cadAbrir({ T: BAM.T.grupos, titulo: g ? 'Editar o grupo' : 'Novo grupo', campos: BAM_CAMPOS_GRUPO, d: g, pref: 'gr', certo: g ? 'Grupo atualizado.' : 'Grupo criado.', gravar: d => cadTabela('grupos_biomonitor', g, d), fim: bamCarregar }) }
function bamPraiaForm(p) {
  cadAbrir({ T: BAM.T.praias, titulo: p ? 'Editar a praia' : 'Nova praia', campos: BAM_CAMPOS_PRAIA, d: p, pref: 'pr', janela: 700, certo: p ? 'Praia atualizada.' : 'Praia cadastrada. Falta desenhar no mapa.', gravar: d => cadTabela('praias_monitoramento', p, d), fim: bamCarregar })
}
function bamPraiaCorpo(p) {
  const t = p.area_geojson || p.lat != null, n = v => v ? formatNum(v) : ''
  return cadFicha(BAM_CAMPOS_PRAIA, p, { titulo: 'Praia', botoes: cadBtn('editar', 'Editar') + (bamVezPraia(p) === 'mapa' ? '' : cadBtn('desenhar', 'Mudar o desenho')) + (t ? cadBtn('mapa', 'Ver no mapa') : '') })
    + imtSec('Tamanho e temporadas', imtDl([['Comprimento', p.comprimento_m ? esc(formatNum(p.comprimento_m) + ' m') : ''], ['Área', p.area_ha ? esc(formatNum(p.area_ha, 2) + ' ha') : ''], ['Temporadas', esc(BAM.tp.filter(x => x.praia_id === p.id).map(x => bamDe('temporadas', x.temporada_id).nome).filter(Boolean).join(', '))]]))
    + imtSec('Ninhos já registrados', imtDl([['Ninhos', p.ninhos_total ? esc(`${formatNum(p.ninhos_total)} (${formatNum(p.ninhos_proprios || 0)} daqui, ${formatNum(p.ninhos_recebidos || 0)} recebidos)`) : 'Nenhum'], ['Incubando agora', n(p.ninhos_incubando_aqui)], ['Ovos', n(p.ovos_postura_total)], ['Ovos perdidos', n(p.ovos_perdidos_total)], ['Filhotes vivos', n(p.filhotes_vivos)], ['Com anomalia', n(p.filhotes_anomalia)], ['Eclosão', p.taxa_eclosao_pct != null ? esc(formatNum(p.taxa_eclosao_pct, 1) + '%') : ''], ['Contagem estimada', p.ninhos_postura_estimada ? esc(imtQtd(p.ninhos_postura_estimada, 'ninho falta confirmar', 'ninhos faltam confirmar')) : '']]))
}
async function bamPraiaAcao(acao, p) {
  if (acao === 'editar') bamPraiaForm(p)
  else if (acao === 'desenhar') bamDesenhar(p)
  else if (await BAM.abas.ir('mapa')) bamMapaGeral(p.id)
}
function bamBercarioForm(b) {
  cadAbrir({ T: BAM.T.bercarios, titulo: b ? 'Editar o berçário' : 'Novo berçário', campos: BAM_CAMPOS_BERCARIO, d: b, pref: 'be', certo: b ? 'Berçário atualizado.' : 'Berçário cadastrado.', gravar: d => cadTabela('bercarios', b, b ? { ...d, atualizado_em: new Date().toISOString() } : d), fim: bamCarregar })
}
async function bamPlaca(b) {
  try {
    const pdf = await bioEtiquetaBercarioMontarPdfVias({ codigo: b.codigo, nome: b.nome, tipo: b.tipo, capacidade_max: b.capacidade_max, responsavel_nome: bamDe('monitores', b.responsavel_id).nome_completo || null, uc_nome: bamDe('ucs', b.uc_id).nome || null }, 1)
    pdf.save(`etiqueta-bercario-${b.codigo}.pdf`)
  } catch (e) { toast('A placa não foi gerada: ' + e.message, 'error') }
}

// ── Temporadas ──────────────────────────────────────────────────────
function bamTemporadaPasso(t) {
  if (bamPassou(t)) return { texto: `A data de fim foi ${formatData(t.data_fim)}. Encerre para o app parar de aceitar ninhos novos, ou aumente o prazo em Editar.`, acao: 'encerrar', rotulo: 'Encerrar a temporada' }
  if (t.status === 'planejada') return { texto: 'Quando o trabalho de campo começar, ative: o app passa a registrar nesta temporada.', acao: 'ativar', rotulo: 'Ativar a temporada' }
  return null
}
function bamTemporadaCorpo(t) {
  const l = BAM.tp.filter(x => x.temporada_id === t.id).map(x => ({ ...x, p: bamDe('praias', x.praia_id) })).sort((a, b) => String(a.p.nome).localeCompare(b.p.nome, 'pt-BR')), metas = l.reduce((s, x) => s + (x.meta_ninhos || 0), 0)
  return cadFicha(BAM_CAMPOS_TEMPORADA, t, { titulo: 'Temporada', botoes: cadBtn('editar', 'Editar') + (t.status === 'em_andamento' && !bamPassou(t) ? cadBtn('encerrar', 'Encerrar') : '') + (t.status === 'encerrada' && !t.is_atual ? cadBtn('ativar', 'Ativar de novo') : '') })
    + imtSec(`Praias (${l.length})`, `${metas ? `<p class="imt-nota imt-nota-1">Meta: ${esc(formatNum(metas))} ninhos.</p>` : ''}${cadLinhas(l.map(x => [esc(x.p.nome || 'Praia não encontrada'), '', x.meta_ninhos ? esc(imtQtd(x.meta_ninhos, 'ninho', 'ninhos')) : '']), 'Nenhuma praia escolhida.')}<div class="imt-docs">${cadBtn('praias', 'Escolher as praias')}</div>`)
}
function bamTemporadaForm(t) {
  cadAbrir({ T: BAM.T.temporadas, titulo: t ? 'Editar a temporada' : 'Nova temporada', campos: BAM_CAMPOS_TEMPORADA, d: t, pref: 'te', certo: t ? 'Temporada atualizada.' : 'Temporada criada.', fim: bamCarregar,
    gravar: async d => {
      if (t) return cadTabela('temporadas_biomonitor', t, d)
      const { data: id, error } = await db.rpc('gerar_nova_temporada', { p_programa_id: d.programa_id, p_nome: d.nome, p_ano_base: d.ano_base, p_data_inicio: d.data_inicio, p_data_fim: d.data_fim, p_clonar_de: null, p_ativar: d.ativar })
      if (error) return { error: error.code === '23505' ? 'já existe uma temporada desse programa nesse ano.' : error }
      const mais = [!d.clonar && await db.from('temporada_praias').delete().eq('temporada_id', id), d.observacoes && await db.from('temporadas_biomonitor').update({ observacoes: d.observacoes }).eq('id', id)]
      return { id, aviso: mais.some(r => r && r.error) ? 'Temporada criada, mas confira as praias e as observações: uma parte não foi salva.' : '' }
    } })
}
async function bamTemporadaAcao(acao, t) {
  if (acao === 'editar') bamTemporadaForm(t)
  else if (acao === 'praias') bamEscolherPraias(t)
  else if (acao === 'ativar') {
    const outra = BAM.temporadas.find(x => x.programa_id === t.programa_id && x.is_atual && x.id !== t.id)
    if (await sigucConfirmar({ titulo: `Ativar "${t.nome}"?`, texto: outra ? `"${outra.nome}" será encerrada e deixa de aceitar ninhos novos. Os dados dela continuam guardados.` : 'O app passa a registrar nesta temporada.', ok: 'Ativar' })) bamFeito(await db.rpc('ativar_temporada', { p_temporada_id: t.id }), 'Temporada ativada.', t.id)
  } else if (await sigucConfirmar({ titulo: `Encerrar "${t.nome}"?`, texto: 'Ela deixa de aceitar ninhos novos. Os dados continuam guardados.', ok: 'Encerrar', perigo: true })) bamFeito(await db.rpc('encerrar_temporada', { p_temporada_id: t.id, p_arquivar: false }), 'Temporada encerrada.', t.id)
}
function bamEscolherPraias(t) {
  const antes = Object.fromEntries(BAM.tp.filter(x => x.temporada_id === t.id).map(x => [x.praia_id, x])), doPrograma = BAM.praias.filter(p => p.programa_id === t.programa_id || antes[p.id])
  const j = imtJanela(`Praias: ${t.nome}`, `<p class="imt-nota imt-nota-1">Marque as praias desta temporada. A meta de ninhos é opcional.</p><ul class="cad-itens">${doPrograma.map(p => `<li data-praia="${esc(p.id)}"><label class="imt-check"><input type="checkbox"${antes[p.id] ? ' checked' : ''}> <span>${esc(p.nome)}</span></label>
    <input class="form-control bam-meta" type="number" min="0" step="1" placeholder="Meta" aria-label="Meta de ninhos: ${esc(p.nome)}" value="${esc((antes[p.id] || {}).meta_ninhos ?? '')}"></li>`).join('') || '<li>Nenhuma praia neste programa.</li>'}</ul>`, 'Salvar', 560)
  j.ok.addEventListener('click', async () => {
    const linhas = [...j.el.querySelectorAll('[data-praia]')].map(li => { const m = li.querySelector('.bam-meta').value; return { praia_id: li.dataset.praia, on: li.querySelector('[type=checkbox]').checked, meta_ninhos: m ? parseInt(m, 10) : null } })
    const entra = linhas.filter(x => x.on && (!antes[x.praia_id] || (antes[x.praia_id].meta_ninhos ?? null) !== x.meta_ninhos)).map(x => ({ temporada_id: t.id, praia_id: x.praia_id, ativa: true, meta_ninhos: x.meta_ninhos }))
    const sai = linhas.filter(x => !x.on && antes[x.praia_id]).map(x => x.praia_id)
    const volta = btnEspera(j.ok)
    let r = entra.length ? await db.from('temporada_praias').upsert(entra, { onConflict: 'temporada_id,praia_id' }) : {}
    if (!r.error && sai.length) r = await db.from('temporada_praias').delete().eq('temporada_id', t.id).in('praia_id', sai)
    volta()
    if (!r.error) j.fechar()
    bamFeito({ error: cadErro(r.error) }, 'Praias da temporada atualizadas.', t.id)
  })
}

// ── Espécies e alertas ──────────────────────────────────────────────
function bamEspecieForm(e) {
  cadAbrir({ T: BAM.T.especies, titulo: e ? 'Editar a espécie' : 'Nova espécie', campos: BAM_CAMPOS_ESPECIE, d: e, pref: 'es', certo: e ? 'Espécie atualizada.' : 'Espécie cadastrada.', fim: bamCarregar,
    gravar: async d => { const r = await cadTabela('especies_quelonio_catalogo', e, d); return r.error && /enum/.test(r.error.message) ? { error: 'este código ainda não existe no banco de dados.' } : r } })
}
async function bamEspecieAcao(acao, e) {
  if (acao === 'editar') { bamEspecieForm(e); return }
  if (e.ativo && !(await sigucConfirmar({ titulo: `Desativar ${e.nome_popular}?`, texto: 'Ela deixa de aparecer no app. Os ninhos já registrados continuam com o nome certo.', ok: 'Desativar', perigo: true }))) return
  bamFeito(await cadTabela('especies_quelonio_catalogo', e, { ativo: !e.ativo }), e.ativo ? 'Espécie desativada.' : 'Espécie ativada.', e.id)
}
async function bamAlertaAcao(status, a) {
  const tratar = p_observacao => db.rpc('quelonio_tratar_alerta', { p_alerta_id: a.id, p_status: status, p_observacao })
  if (status === 'ciente') { bamFeito(await tratar(null), 'Alerta marcado como visto.', a.id); return }
  const res = status === 'resolvido'
  cadAbrir({ T: BAM.T.alertas, dentro: true, pref: 'al', titulo: res ? 'Resolver o alerta' : 'Descartar o alerta', rotulo: res ? 'Resolver' : 'Descartar', perigo: !res, certo: res ? 'Alerta resolvido.' : 'Alerta descartado.', campos: [{ k: 'obs', r: res ? 'O que foi feito' : 'Por que não vale', t: 'area' }], gravar: d => tratar(d.obs), fim: () => bamCarregar() })
}
