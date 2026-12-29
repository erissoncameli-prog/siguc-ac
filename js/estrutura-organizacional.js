// Estrutura Organizacional: setores e quem chefia, onde cada um trabalha, substituições, acesso por setor e credenciamentos. Prefixo est.
// Listas e fichas na peça comum (js/cadastro.js). Regras do acesso: docs/acesso-por-organograma.md.
// O cargo de chefia nasce sozinho com o setor (gatilho no banco) e só aceita uma pessoa por vez: trocar = fechar a chefia atual e abrir a nova.

const EST = { setores: [], cargos: [], cargosTodos: [], pessoas: [], ocupacoes: [], subst: [], lotacoes: [], modulos: [], donos: [], cred: [], T: {}, abas: null, eu: null }

// Na ordem em que aparecem no organograma. O que conta como setor em Tarefas, Pulso e Comunicados é regra do banco (_unidade_e_setor, migration 461)
const EST_TIPO = { secretaria: 'Secretaria', gabinete: 'Gabinete', diretoria: 'Diretoria', centro: 'Centro integrado', departamento: 'Departamento', coordenacao: 'Coordenadoria', assessoria: 'Assessoria ou controle', divisao: 'Divisão', setorial: 'Setorial', setor: 'Setor', nucleo: 'Núcleo', colegiado: 'Colegiado ou fundo' }
const EST_NIVEL = { secretario: 'Secretário', diretor: 'Diretor', coordenador: 'Chefe de divisão ou assessoria', chefe_deuc: 'Chefe de departamento, coordenadoria ou centro', gestor_uc: 'Gestor de núcleo', analista_uc: 'Chefe de setor', pesquisador_externo: 'Pesquisador' }
const EST_MOTIVO = { ferias: 'Férias', licenca: 'Licença', interinidade: 'Interinidade', viagem: 'Viagem de serviço', outro: 'Outro' }
const EST_ACESSO = { editar: 'Editar', visualizar: 'Só ver' }
const EST_CHEFIA = {
  vago:     { rotulo: 'Sem chefia', curto: 'Sem chefia', dica: 'O cargo está vago', urgente: true },
  interino: { rotulo: 'Com substituto agora', curto: 'Substituto' },
  ok:       { rotulo: 'Com chefia' },
  livre:    { rotulo: 'Não precisam de chefia', curto: 'Sem chefia própria', dica: 'Colegiados e caixas que só agrupam' },
  inativa:  { rotulo: 'Desativados' },
}
const EST_LOTACAO = {
  sem:   { rotulo: 'Falta dizer onde trabalha', curto: 'Sem lotação', dica: 'Algumas telas dependem disso', urgente: true },
  com:   { rotulo: 'Com lotação' },
  campo: { rotulo: 'Brigadistas', dica: 'Usam só o app: não precisam de lotação' },
}
const EST_SUBST = { agora: { rotulo: 'Valendo agora' }, depois: { rotulo: 'Ainda vão começar', curto: 'Depois' }, fim: { rotulo: 'Encerradas' } }
const EST_CRED = {
  vence:    { rotulo: 'Vencem em até 15 dias', curto: 'Vencendo', dica: 'Renove, se ainda precisa', urgente: true },
  ativo:    { rotulo: 'Ativos' }, agendado: { rotulo: 'Ainda vão começar', curto: 'Depois' }, expirado: { rotulo: 'Vencidos' }, revogado: { rotulo: 'Revogados' },
}

const estAntes = (dia, n) => { const d = new Date(dia + 'T12:00:00'); d.setDate(d.getDate() - n); return imtDia(d) }
const estSetor = id => EST.setores.find(s => s.id === id)
const estNome = s => s ? (s.nome && s.nome !== s.sigla ? `${s.sigla} — ${s.nome}` : s.sigla) : ''
const estCargo = s => EST.cargos.find(c => c.unidade_sigla === s.sigla)
// Caixa sem cargo ativo (Gabinete, Ouvidorias, CEMAF…) só agrupa: quem responde é a de cima ou as de dentro
const estChefia = s => { const c = estCargo(s); return !s.ativo ? 'inativa' : c && c.substituto_id ? 'interino' : c && c.titular_id ? 'ok' : !c || s.tipo === 'colegiado' ? 'livre' : 'vago' }
const estLotacoesDe = id => [...EST.cargos.filter(c => c.titular_id === id).map(c => ({ chefia: true, sigla: c.unidade_sigla, nome: c.unidade_nome, desde: c.titular_desde, portaria: c.portaria_nomeacao })),
  ...EST.lotacoes.filter(l => l.usuario_id === id).map(l => ({ id: l.id, unidade: l.unidade_org_id, sigla: l.unidade_sigla, nome: l.unidade_nome, desde: l.data_inicio, portaria: l.portaria, principal: l.principal, obs: l.observacoes }))]
const estLotacao = p => estLotacoesDe(p.id).length ? 'com' : p.perfil === 'brigadista' ? 'campo' : 'sem'
const estSubst = d => !d.ativa || d.data_fim < imtDia() ? 'fim' : d.data_inicio > imtDia() ? 'depois' : 'agora'
const estCred = c => c.situacao === 'ativo' && c.dias_restantes != null && c.dias_restantes <= 15 ? 'vence' : c.situacao
const estPorNome = k => l => [...l].sort((a, b) => String(a[k]).localeCompare(b[k], 'pt-BR'))
const _estPares = o => Object.fromEntries(cadPares(o).map(([k, r]) => [k, { rotulo: r }]))

const estDefs = {
  setores: {
    campos: {
      chefia: { titulo: 'Chefia', valor: estChefia, opcoes: EST_CHEFIA },
      tipo: { titulo: 'Tipo', valor: s => s.tipo, opcoes: _estPares(EST_TIPO) },
      pai: { titulo: 'Faz parte de', valor: s => s.pai_id, nome: s => (estSetor(s.pai_id) || {}).sigla || '—', grupo: s => estNome(estSetor(s.pai_id)), sem: 'No topo', todos: 'Todos' },
    },
    texto: s => { const c = estCargo(s) || {}; return [s.sigla, s.nome, ...(s.anteriores || []), c.denominacao, c.titular_nome, c.substituto_nome].join(' ') },
    ordenar: l => [...l].sort((a, b) => Object.keys(EST_TIPO).indexOf(a.tipo) - Object.keys(EST_TIPO).indexOf(b.tipo) || a.sigla.localeCompare(b.sigla, 'pt-BR')),
  },
  pessoas: {
    campos: {
      lotacao: { titulo: 'Lotação', valor: estLotacao, opcoes: EST_LOTACAO },
      setor: { titulo: 'Setor', valor: p => estLotacoesDe(p.id).map(l => l.sigla), nome: (p, v) => v, todos: 'Todos' },
      grupo: { titulo: 'Setor', soAgrupar: true, valor: p => (estLotacoesDe(p.id).find(l => l.principal) || estLotacoesDe(p.id)[0] || {}).sigla, nome: p => { const l = estLotacoesDe(p.id); const x = l.find(y => y.principal) || l[0]; return x ? estNome(x) : '' }, sem: 'Sem lotação' },
    },
    marcas: { chefe: { rotulo: 'Só quem chefia', vale: p => estLotacoesDe(p.id).some(l => l.chefia) } },
    texto: p => [p.nome_completo, p.email, p.cargo, ...estLotacoesDe(p.id).flatMap(l => [l.sigla, l.nome])].join(' '),
  },
  subst: {
    campos: { quando: { titulo: 'Quando', valor: estSubst, opcoes: EST_SUBST }, motivo: { titulo: 'Motivo', valor: d => d.motivo, nome: d => EST_MOTIVO[d.motivo] || d.motivo, sem: 'Sem motivo', todos: 'Todos' } },
    texto: d => [estQuem(d.delegante), estQuem(d.delegado), (d.cargos || {}).denominacao, d.portaria].join(' '),
    ordenar: l => [...l].sort((a, b) => String(b.data_inicio).localeCompare(a.data_inicio)),
  },
  acesso: {
    campos: { dono: { titulo: 'Setor dono', valor: m => estDonos(m).length ? 'com' : 'sem', opcoes: { com: { rotulo: 'Com setor dono' }, sem: { rotulo: 'Sem setor dono', dica: 'Vale o perfil de cada um' } } }, setor: { titulo: 'Setor', valor: m => estDonos(m).map(d => d.unidade_sigla), nome: (m, v) => v, todos: 'Todos' } },
    marcas: { vale: { rotulo: 'Já vale na prática', vale: m => m.exige_lotacao } },
    texto: m => [m.nome, m.chave, ...estDonos(m).flatMap(d => [d.unidade_sigla, d.unidade_nome])].join(' '),
  },
  cred: {
    campos: { situacao: { titulo: 'Situação', valor: estCred, opcoes: EST_CRED }, modulo: { titulo: 'Tela', valor: c => c.modulo_id, nome: c => c.modulo_nome, todos: 'Todas' } },
    texto: c => [c.usuario_nome, c.modulo_nome, c.justificativa, c.concedido_por_nome].join(' '),
  },
}
const estQuem = x => (x && x.nome_completo) || 'Sem nome'
const estDonos = m => EST.donos.filter(d => d.modulo_id === m.id)

// ── Campos ──────────────────────────────────────────────────────────
const estOpPessoas = () => EST.pessoas.map(p => [p.id, p.nome_completo])
const estOpSetores = d => EST.setores.filter(s => s.ativo && !(d && d.id === s.id)).map(s => [s.id, estNome(s)])
const estOpLotacao = () => EST.setores.filter(s => s.ativo && s.tipo !== 'colegiado').map(s => [s.id, estNome(s)])   // ninguém é lotado em colegiado
const estOpCargos = () => EST.cargosTodos.map(c => [c.id, `${c.denominacao} (${(c.unidades_organizacionais || {}).sigla || ''})`])
const EST_PORTARIA = { k: 'portaria', r: 'Portaria', ph: 'Portaria nº 12/2026' }
const EST_CAMPOS_SETOR = [
  { k: 'sigla', r: 'Sigla', obr: true, ph: 'DEUC', trava: d => d ? 'A sigla não muda depois de criada.' : '' },
  { k: 'tipo', r: 'Tipo', t: 'escolha', obr: true, novo: 'departamento', ops: cadPares(EST_TIPO) },
  { k: 'nome', r: 'Nome completo', obr: true, largo: true, ph: 'Departamento de …' },
  { k: 'pai_id', r: 'Faz parte de', t: 'escolha', largo: true, vazio: 'Nenhum: fica no topo', ops: estOpSetores, atual: d => estNome(estSetor(d.pai_id)) },
]
const EST_CAMPOS_CHEFIA = [
  { k: 'usuario_id', r: 'Quem chefia', t: 'escolha', obr: true, largo: true, ops: estOpPessoas, dica: 'Só aparece quem tem conta ativa em Usuários.' },
  { k: 'data_inicio', r: 'Desde', t: 'data', obr: true, dica: 'A data da nomeação.' },
  { k: 'data_fim', r: 'Último dia', t: 'data', dica: 'Só se já terminou.', confere: (v, d) => v && v < d.data_inicio ? 'O último dia é antes do começo.' : '' },
  EST_PORTARIA, { k: 'observacoes', r: 'Observações', t: 'area', linhas: 2 },
]
const EST_CAMPOS_SUBST = [
  { k: 'cargo_id', r: 'Cargo', t: 'escolha', obr: true, largo: true, ops: estOpCargos },
  { k: 'delegante_id', r: 'Quem se afasta', t: 'escolha', obr: true, ops: estOpPessoas },
  { k: 'delegado_id', r: 'Quem fica no lugar', t: 'escolha', obr: true, ops: estOpPessoas, confere: (v, d) => v === d.delegante_id ? 'Quem se afasta e quem fica no lugar são a mesma pessoa.' : '' },
  { k: 'data_inicio', r: 'Primeiro dia', t: 'data', obr: true },
  { k: 'data_fim', r: 'Último dia', t: 'data', obr: true, confere: (v, d) => v < d.data_inicio ? 'O último dia é antes do primeiro.' : '' },
  { k: 'motivo', r: 'Motivo', t: 'escolha', vazio: 'Não informar', ops: cadPares(EST_MOTIVO) }, EST_PORTARIA,
]
const EST_CAMPOS_LOTACAO = [
  { k: 'usuario_id', r: 'Pessoa', t: 'escolha', obr: true, largo: true, ops: estOpPessoas, dica: 'Não apareceu? Crie antes em Usuários.' },
  { k: 'unidade_org_id', r: 'Setor onde trabalha', t: 'escolha', obr: true, largo: true, ops: estOpLotacao },
  { k: 'principal', r: 'É o setor principal', t: 'sim', novo: true, largo: true, dica: 'Cada pessoa só tem um principal.' },
  { k: 'data_inicio', r: 'Desde', t: 'data', obr: true, novo: () => imtDia() }, EST_PORTARIA, { k: 'observacoes', r: 'Observações', t: 'area', linhas: 2 },
]
const EST_CAMPOS_DONO = [
  { k: 'unidade_org_id', r: 'Setor dono', t: 'escolha', obr: true, largo: true, ops: estOpLotacao, dica: 'Os setores abaixo dele recebem o mesmo nível. Quem chefia acima só vê.' },
  { k: 'nivel_concedido', r: 'O que o setor pode', t: 'escolha', obr: true, novo: 'editar', ops: cadPares(EST_ACESSO) }, { k: 'observacoes', r: 'Observações', t: 'area', linhas: 2 },
]
const EST_CAMPOS_CRED = [
  { k: 'usuario_id', r: 'Pessoa', t: 'escolha', obr: true, largo: true, ops: estOpPessoas },
  { k: 'modulo_id', r: 'Tela', t: 'escolha', obr: true, largo: true, ops: () => EST.modulos.map(m => [m.id, `${m.nome} (${m.grupo})`]) },
  { k: 'nivel', r: 'O que pode', t: 'escolha', obr: true, novo: 'visualizar', ops: [['visualizar', 'Só ver'], ['editar', 'Editar']], dica: 'Nunca passa do que o perfil da pessoa permite.' },
  { k: 'prazo', r: 'Prazo', t: 'escolha', obr: true, novo: '90', ops: [['30', '30 dias'], ['90', '90 dias'], ['180', '180 dias']], dica: 'Termina sozinho no fim do prazo.' },
  { k: 'justificativa', r: 'Por que precisa', t: 'area', obr: true, dica: 'Pelo menos 20 letras. Fica guardada.', confere: v => v.length < 20 ? 'Explique com pelo menos 20 letras.' : '' }, EST_PORTARIA,
]

// ── Página ──────────────────────────────────────────────────────────
async function estIniciar() {
  const eu = EST.eu = await cadEntrar(['super_admin'])
  if (!eu) return
  cadMontar(gerarLayout('Estrutura Organizacional', 'estrutura-organizacional'), imtAbasHTML('est', 'O que ver', [
    { id: 'setores', rotulo: 'Setores', icone: 'building' }, { id: 'pessoas', rotulo: 'Pessoas', icone: 'users' }, { id: 'substituicoes', rotulo: 'Substituições', icone: 'swap' }, { id: 'organograma', rotulo: 'Organograma', icone: 'layers' },
    { id: 'acesso', rotulo: 'Acesso por setor', icone: 'shield' }, { id: 'credenciamentos', rotulo: 'Credenciamentos', icone: 'key' }]))
  const comum = { acoes: document.getElementById('est-acoes'), eu: eu.id }, onde = id => document.getElementById('est-' + id)
  const T = EST.T
  T.setores = cadTela({ ...comum, id: 'ests', el: onde('setores'), chave: 'siguc_estrutura_tela', um: 'setor', varios: 'setores', buscar: 'Buscar setor ou quem chefia…',
    def: estDefs.setores, lista: () => EST.setores, agrupar: { chefia: 'Chefia', pai: 'Faz parte de' }, novo: { rotulo: 'Novo setor', abrir: () => estSetorForm() },
    linha: s => { const c = estCargo(s) || {}, q = estChefia(s); return { titulo: estNome(s), meta: esc([EST_TIPO[s.tipo] || s.tipo, s.pai_id ? 'faz parte de ' + ((estSetor(s.pai_id) || {}).sigla || '—') : 'no topo'].join(' · ')),
      sit: { vago: 'Sem chefia', interino: c.substituto_nome, ok: c.titular_nome, livre: '', inativa: 'Desativado' }[q], nivel: { vago: 'erro', interino: 'info' }[q] || 'neutro', extra: q === 'interino' ? `no lugar de ${esc(c.titular_nome || '—')}` : '' } },
    cabeca: s => s.sigla, titulo: s => s.nome, sub: s => esc(EST_TIPO[s.tipo] || s.tipo),
    sit: s => ({ vago: ['Sem chefia', 'erro'], interino: ['Com substituto agora', 'info'], ok: ['Com chefia', 'feito'], livre: ['Não precisa de chefia', 'neutro'], inativa: ['Desativado', 'neutro'] })[estChefia(s)], passo: estSetorPasso, corpo: estSetorCorpo, acao: estSetorAcao })
  T.pessoas = cadTela({ ...comum, id: 'estp', el: onde('pessoas'), chave: 'siguc_estrutura_pessoas_tela', um: 'pessoa', varios: 'pessoas', fem: true, buscar: 'Buscar pessoa ou setor…',
    def: estDefs.pessoas, lista: () => EST.pessoas, agrupar: { lotacao: 'Lotação', grupo: 'Setor' }, novo: { rotulo: 'Nova lotação', abrir: () => estLotar() },
    linha: p => { const l = estLotacoesDe(p.id), q = estLotacao(p); return { titulo: p.nome_completo, meta: esc(p.cargo || p.email), sit: q === 'com' ? l.map(x => x.sigla).join(', ') : q === 'sem' ? 'Sem lotação' : 'Brigadista', nivel: { com: 'neutro', sem: 'erro', campo: 'neutro' }[q], extra: l.some(x => x.chefia) ? 'Chefia' : '' } },
    titulo: p => p.nome_completo, sub: p => esc(p.cargo || p.email), sit: p => ({ com: ['Com lotação', 'feito'], sem: ['Falta dizer onde trabalha', 'erro'], campo: ['Brigadista: usa só o app', 'info'] })[estLotacao(p)], passo: estPessoaPasso, corpo: estPessoaCorpo, acao: estPessoaAcao })
  T.substituicoes = cadTela({ ...comum, id: 'estd', el: onde('substituicoes'), chave: 'siguc_estrutura_subst_tela', um: 'substituição', varios: 'substituições', fem: true, buscar: 'Buscar pessoa ou cargo…',
    vazia: 'Nenhuma substituição registrada. Use quando quem chefia sai de férias ou viaja.',
    def: estDefs.subst, lista: () => EST.subst, agrupar: { quando: 'Quando', motivo: 'Motivo' }, novo: { rotulo: 'Nova substituição', abrir: () => estSubstituir() },
    linha: d => { const q = estSubst(d); return { titulo: `${estQuem(d.delegado)} no lugar de ${estQuem(d.delegante)}`, meta: esc((d.cargos || {}).denominacao || ''), sit: q === 'fim' ? 'Encerrada' : `${q === 'agora' ? 'Até' : 'De'} ${formatData(q === 'agora' ? d.data_fim : d.data_inicio)}`, nivel: { agora: 'info', depois: 'neutro', fim: 'neutro' }[q], extra: esc(EST_MOTIVO[d.motivo] || '') } },
    titulo: d => `${estQuem(d.delegado)} no lugar de ${estQuem(d.delegante)}`, sub: d => esc((d.cargos || {}).denominacao || ''), sit: d => ({ agora: [`Vale até ${formatData(d.data_fim)}`, 'info'], depois: [`Começa em ${formatData(d.data_inicio)}`, 'neutro'], fim: ['Encerrada', 'neutro'] })[estSubst(d)],
    corpo: d => cadFicha(EST_CAMPOS_SUBST, { ...d }, { titulo: 'Substituição', botoes: estSubst(d) !== 'fim' ? cadBtn('encerrar', 'Encerrar agora') : '' }),
    acao: async (a, d) => {
      if (!(await sigucConfirmar({ titulo: 'Encerrar esta substituição?', texto: `${estQuem(d.delegado)} deixa de responder pelo cargo a partir de agora.`, ok: 'Encerrar', perigo: true }))) return
      estFeito(await cadTabela('delegacoes_temporarias', d, { ativa: false, data_fim: imtDia() }), 'Substituição encerrada.', d.id)
    } })
  T.acesso = cadTela({ ...comum, id: 'esta', el: onde('acesso'), chave: 'siguc_estrutura_acesso_tela', um: 'tela', varios: 'telas', fem: true, buscar: 'Buscar tela ou setor…', def: estDefs.acesso, lista: () => EST.modulos, agrupar: { dono: 'Setor dono', setor: 'Setor' },
    pe: () => '<div class="imt-pe-texto"><p>Diz de qual setor é cada tela. Quem trabalha nele, ou em setor abaixo, recebe o nível marcado; quem chefia acima só vê.</p></div>',
    linha: m => { const d = estDonos(m); return { titulo: m.nome, meta: esc(m.grupo), sit: d.length ? d.map(x => x.unidade_sigla).join(', ') : 'Sem setor dono', nivel: d.length ? 'info' : 'neutro', extra: m.exige_lotacao ? 'Já vale' : '' } },
    titulo: m => m.nome, sub: m => esc(m.grupo), sit: m => m.exige_lotacao ? ['Já vale: entra quem é do setor dono', 'feito'] : ['Ainda vale o perfil de cada um', 'neutro'],
    corpo: m => imtSec('Setores donos', cadLinhas(estDonos(m).map(d => [esc(estNome({ sigla: d.unidade_sigla, nome: d.unidade_nome })), esc(EST_ACESSO[d.nivel_concedido] || d.nivel_concedido) + (d.observacoes ? ' · ' + esc(d.observacoes) : ''), cadBtn('tirar', 'Tirar', ` data-id="${esc(d.id)}" aria-label="Tirar ${esc(d.unidade_sigla)}"`)]), m.exige_lotacao ? 'Nenhum setor. Sem dono, vale o perfil de cada um.' : 'Nenhum setor.') + `<div class="imt-docs">${cadBtn('dono', 'Dar a um setor')}</div>`),
    acao: estAcessoAcao })
  T.credenciamentos = cadTela({ ...comum, id: 'estc', el: onde('credenciamentos'), chave: 'siguc_estrutura_cred_tela', um: 'credenciamento', varios: 'credenciamentos', buscar: 'Buscar pessoa ou tela…', def: estDefs.cred, lista: () => EST.cred, agrupar: { situacao: 'Situação', modulo: 'Tela' },
    novo: { rotulo: 'Conceder', abrir: () => estCredenciar() }, vazia: 'Nenhum credenciamento. Use só para exceção: alguém de outro setor que precisa de uma tela por um tempo.',
    linha: c => { const q = estCred(c); return { titulo: c.usuario_nome, meta: esc(`${c.modulo_nome} · ${EST_ACESSO[c.nivel] || c.nivel}`), sit: { vence: `Vence em ${imtQtd(c.dias_restantes, 'dia', 'dias')}`, ativo: `Até ${formatData(c.data_fim)}`, agendado: `Começa em ${formatData(c.data_inicio)}`, expirado: 'Vencido', revogado: 'Revogado' }[q], nivel: { vence: 'alerta', ativo: 'feito' }[q] || 'neutro' } },
    titulo: c => c.usuario_nome, sub: c => esc(`${c.modulo_nome} · ${EST_ACESSO[c.nivel] || c.nivel}`), sit: c => ({ vence: [`Vence em ${imtQtd(c.dias_restantes, 'dia', 'dias')}`, 'alerta'], ativo: [`Ativo até ${formatData(c.data_fim)}`, 'feito'], agendado: [`Começa em ${formatData(c.data_inicio)}`, 'neutro'], expirado: ['Vencido', 'neutro'], revogado: ['Revogado', 'erro'] })[estCred(c)],
    passo: c => estCred(c) === 'vence' ? { texto: 'Se a pessoa ainda precisa desta tela, renove. Senão, deixe vencer: o acesso some sozinho.', acao: 'renovar', rotulo: 'Renovar' } : null, corpo: estCredCorpo, acao: estCredAcao })
  EST.abas = cadAbas(T, { organograma: () => {} })
  onde('organograma').addEventListener('click', ev => {
    const b = ev.target.closest('[data-setor]'), d = ev.target.closest('.est-dobra'), tudo = ev.target.closest('[data-abrir]')
    if (b) estIr('setores', b.dataset.setor)
    else if (tudo) onde('organograma').querySelectorAll('.est-dobra').forEach(x => x.setAttribute('aria-expanded', String(x.parentElement.classList.toggle('aberto', !!tudo.dataset.abrir))))
    else if (d) d.setAttribute('aria-expanded', String(d.parentElement.classList.toggle('aberto')))
  })
  const { ver, item } = imtLerEndereco()
  await EST.abas.ir(ver)
  await estCarregar(item)
}
async function estIr(aba, item) { if (await EST.abas.ir(aba)) EST.T[aba].abrir(item) }

async function estCarregar(item) {
  const [ca, cg, us, oc, dl, un, lo, mo, dn, cr] = await Promise.all([
    db.from('cargos_atuais').select('*'),
    db.from('cargos').select('*,unidades_organizacionais(sigla,nome)').eq('ativo', true).order('nivel'),
    imtTudo(() => db.from('usuarios').select('id,nome_completo,email,perfil,cargo').eq('ativo', true).order('nome_completo').order('id')),
    db.from('cargo_ocupacoes').select('*,usuarios(nome_completo)').order('data_inicio', { ascending: false }),
    db.from('delegacoes_temporarias').select('*,cargos(denominacao),delegante:usuarios!delegacoes_temporarias_delegante_id_fkey(nome_completo),delegado:usuarios!delegacoes_temporarias_delegado_id_fkey(nome_completo)').order('data_inicio', { ascending: false }),
    db.from('unidades_organizacionais').select('*').order('criado_em'),
    db.from('vw_lotacoes_vigentes').select('*'),
    db.from('modulos').select('id,chave,nome,grupo,exige_lotacao').eq('ativo', true).order('grupo').order('ordem'),
    db.from('vw_modulo_unidades').select('*'),
    db.from('vw_credenciamentos').select('*').order('concedido_em', { ascending: false }),
  ])
  cadFalhas([[un, 'Os setores'], [ca, 'As chefias'], [us, 'As pessoas'], [lo, 'As lotações'], [dl, 'As substituições'], [mo, 'As telas'], [dn, 'Os setores donos'], [cr, 'Os credenciamentos']])
  const d = r => r.data || []
  Object.assign(EST, { setores: d(un), cargos: d(ca), cargosTodos: d(cg), pessoas: d(us), ocupacoes: d(oc), subst: d(dl), lotacoes: d(lo), modulos: d(mo), donos: d(dn), cred: d(cr) })
  const vagos = EST.setores.filter(s => estChefia(s) === 'vago').length, sem = EST.pessoas.filter(p => estLotacao(p) === 'sem').length
  document.getElementById('est-frase').textContent = [imtQtd(EST.setores.filter(s => s.ativo && s.tipo !== 'colegiado').length, 'setor', 'setores'), `${vagos} sem chefia`, `${imtQtd(sem, 'pessoa', 'pessoas')} sem lotação`].join(' · ')
  imtContar('est-n-setores', vagos, 'Sem chefia'); imtContar('est-n-pessoas', sem, 'Sem lotação'); imtContar('est-n-substituicoes', EST.subst.filter(x => estSubst(x) === 'agora').length, 'Valendo agora'); imtContar('est-n-credenciamentos', EST.cred.filter(c => estCred(c) === 'vence').length, 'Vencendo')
  estOrganograma()
  for (const [k, T] of Object.entries(EST.T)) T.desenhar(EST.abas.atual === k ? item : undefined)
}
// Resposta de uma gravação sem formulário
function estFeito(r, certo, item) { if (r.error) { toast('Não foi salvo: ' + r.error.message, 'error'); return } toast(certo, 'success'); estCarregar(item) }

function estOrganograma() {
  const filhos = id => estDefs.setores.ordenar(EST.setores.filter(s => s.ativo && (s.pai_id || null) === id))
  const grande = EST.setores.filter(s => s.ativo).length > 30   // com a Secretaria inteira, abre só o primeiro nível
  const no = (s, n) => {
    const c = estCargo(s) || {}, f = filhos(s.id), q = estChefia(s), aberto = !grande || !n
    const quem = q === 'vago' ? 'Sem chefia' : q === 'livre' ? '' : c.substituto_nome ? `${c.substituto_nome} (no lugar de ${c.titular_nome || '—'})` : c.titular_nome
    const caixa = `<button type="button" class="est-no" data-setor="${esc(s.id)}"><span class="imt-meta">${esc(EST_TIPO[s.tipo] || s.tipo)}</span><b>${esc(estNome(s))}</b>${quem ? `<span class="imt-${q === 'vago' ? 'erro' : 'neutro'}">${esc(quem)}</span>` : ''}</button>`
    return `<li${f.length && aberto ? ' class="aberto"' : ''}>${f.length ? `<button type="button" class="est-dobra" aria-expanded="${aberto}" aria-label="Setores de ${esc(s.sigla)}">${bico('chevron-down')}</button>` : ''}${caixa}${f.length ? `<ul>${f.map(x => no(x, n + 1)).join('')}</ul>` : ''}</li>`
  }
  document.getElementById('est-organograma').innerHTML = `<p class="imt-nota imt-nota-1">Clique num setor para ver e mudar.</p>${grande ? '<div class="est-org-acoes"><button type="button" class="btn btn-secondary btn-sm" data-abrir="1">Abrir tudo</button><button type="button" class="btn btn-secondary btn-sm" data-abrir="">Fechar tudo</button></div>' : ''}<ul class="est-arvore">${filhos(null).map(x => no(x, 0)).join('')}</ul>`
}

// ── Setor ───────────────────────────────────────────────────────────
function estSetorPasso(s) {
  if (estChefia(s) === 'vago') return { texto: 'Ninguém chefia este setor. Registre quem foi nomeado.', acao: 'chefia', rotulo: 'Registrar quem chefia' }
  if (estChefia(s) === 'inativa') return { texto: 'O setor está fora do organograma.', acao: 'ativar', rotulo: 'Reativar o setor' }
  return null
}
function estSetorCorpo(s) {
  const c = estCargo(s) || {}, oc = EST.ocupacoes.filter(o => o.cargo_id === c.cargo_id), hoje = imtDia(), q = estChefia(s)
  const antes = oc.filter(o => o.data_fim && o.data_fim < hoje), gente = EST.lotacoes.filter(l => l.unidade_org_id === s.id), abaixo = EST.setores.filter(x => x.pai_id === s.id && x.ativo), telas = EST.donos.filter(d => d.unidade_org_id === s.id)
  return (!c.cargo_id && s.ativo ? imtSec('Chefia', '<p class="imt-nota">Esta caixa só agrupa: não tem chefia própria.</p>')
    : imtSec('Chefia', imtDl([['Cargo', esc(c.denominacao || '')], ['Titular', esc(c.titular_nome || 'Vago')], ['Desde', c.titular_desde ? esc(formatData(c.titular_desde)) : ''], ['Portaria', esc(c.portaria_nomeacao || '')], ['No lugar agora', c.substituto_nome ? esc(`${c.substituto_nome}, até ${formatData(c.delegacao_fim)}`) : ''], ['Nível', esc(EST_NIVEL[c.nivel] || c.nivel || '')], ['Símbolo', esc(c.simbolo || '')]])
      + `<div class="imt-docs">${s.ativo && c.titular_id ? cadBtn('chefia', 'Trocar quem chefia') + cadBtn('vagar', 'Deixou o cargo') + cadBtn('substituir', 'Registrar substituição') : s.ativo && q === 'livre' ? cadBtn('chefia', 'Registrar quem responde') : ''}</div>`))
    + cadFicha(EST_CAMPOS_SETOR, s, { titulo: 'Setor', botoes: cadBtn('editar', 'Editar') + (s.ativo ? cadBtn('desativar', 'Desativar') : '') })
    + imtSec('Nomes anteriores', (s.anteriores || []).length ? `<p class="imt-nota">${esc(s.anteriores.join(' · '))}</p>` : '')
    + imtSec('Quem trabalha aqui', q === 'inativa' ? '' : cadLinhas(gente.map(l => [esc(l.usuario_nome), `Desde ${esc(formatData(l.data_inicio))}${l.principal ? '' : ' · não é o principal'}`, cadBtn('pessoa', 'Abrir', ` data-id="${esc(l.usuario_id)}" aria-label="Abrir ${esc(l.usuario_nome)}"`)]), 'Ninguém lotado, além de quem chefia.'))
    + imtSec('Setores que fazem parte', abaixo.length ? cadLinhas(abaixo.map(x => [esc(estNome(x)), esc((estCargo(x) || {}).titular_nome || (estChefia(x) === 'livre' ? '' : 'Sem chefia')), cadBtn('setor', 'Abrir', ` data-id="${esc(x.id)}" aria-label="Abrir ${esc(x.sigla)}"`)])) : '')
    + imtSec('Telas deste setor', telas.length ? cadLinhas(telas.map(d => [esc(d.modulo_nome), esc(EST_ACESSO[d.nivel_concedido] || d.nivel_concedido)])) : '')
    + imtSec('Quem já chefiou', antes.length ? cadLinhas(antes.map(o => [esc(estQuem(o.usuarios)), esc(`${formatData(o.data_inicio)} a ${formatData(o.data_fim)}${o.portaria ? ' · ' + o.portaria : ''}`)])) : '')
}
function estSetorForm(s) {
  cadAbrir({ T: EST.T.setores, titulo: s ? 'Editar setor' : 'Novo setor', campos: EST_CAMPOS_SETOR, d: s, pref: 'set', certo: s ? 'Setor atualizado.' : 'Setor criado, já com o cargo de chefia.', fim: estCarregar,
    gravar: x => cadTabela('unidades_organizacionais', s, s ? x : { ...x, sigla: x.sigla.toUpperCase() }) })
}
async function estSetorAcao(acao, s, botao) {
  const T = EST.T.setores, c = estCargo(s) || {}
  if (acao === 'editar') estSetorForm(s)
  else if (acao === 'setor') T.abrir(botao.dataset.id)
  else if (acao === 'pessoa') estIr('pessoas', botao.dataset.id)
  else if (acao === 'substituir') estSubstituir(c)
  else if (acao === 'chefia') estChefiar(s, c)
  else if (acao === 'vagar') {
    const atual = estAberta(c)
    cadAbrir({ T, titulo: 'Deixou o cargo', dentro: true, pref: 'vag', certo: 'Registrado. O cargo ficou vago.', fim: () => estCarregar(s.id), antes: `<p>${esc(c.titular_nome)} deixa de chefiar ${esc(s.sigla)}. Se outra pessoa já assumiu, use Trocar quem chefia.</p>`,
      campos: [{ k: 'fim', r: 'Último dia no cargo', t: 'data', obr: true, novo: () => estAntes(imtDia(), 1), confere: v => atual && v < atual.data_inicio ? `O último dia é antes de ${formatData(atual.data_inicio)}, quando começou.` : '' }],
      gravar: ({ fim }) => atual ? cadTabela('cargo_ocupacoes', atual, { data_fim: fim }) : { error: 'não achei a chefia atual. Atualize a página.' } })
  } else {
    const sai = acao === 'desativar'
    if (sai && !(await sigucConfirmar({ titulo: 'Desativar este setor?', texto: 'Ele sai do organograma e das listas. Os setores que fazem parte dele continuam ativos.', ok: 'Desativar', perigo: true }))) return
    estFeito(await cadTabela('unidades_organizacionais', s, { ativo: !sai }), sai ? 'Setor desativado.' : 'Setor reativado.', s.id)
  }
}
const estAberta = c => EST.ocupacoes.find(o => o.cargo_id === c.cargo_id && o.data_inicio <= imtDia() && (!o.data_fim || o.data_fim >= imtDia()))
// O banco não aceita duas pessoas no mesmo cargo no mesmo dia: fecha a chefia atual na véspera e abre a nova. Se a nova falhar, a atual volta como estava.
function estChefiar(s, c) {
  const atual = estAberta(c)
  const campos = EST_CAMPOS_CHEFIA.map(x => x.k !== 'data_inicio' ? x : { ...x, confere: (v, d) => atual && !d.data_fim && v <= atual.data_inicio ? `Precisa ser depois de ${formatData(atual.data_inicio)}, quando ${c.titular_nome} começou.` : '' }).filter(x => !(atual && x.k === 'data_fim'))
  cadAbrir({ T: EST.T.setores, titulo: atual ? 'Trocar quem chefia' : 'Registrar quem chefia', dentro: true, campos, pref: 'che', certo: 'Chefia registrada.', fim: () => estCarregar(s.id),
    antes: atual ? `<p>Hoje é ${esc(c.titular_nome)}. Essa chefia termina na véspera da nova.</p>` : '',
    gravar: async x => {
      if (atual) { const r = await cadTabela('cargo_ocupacoes', atual, { data_fim: estAntes(x.data_inicio, 1) }); if (r.error) return r }
      const r = await cadTabela('cargo_ocupacoes', null, { cargo_id: c.cargo_id, ...x })
      if (r.error && atual) await cadTabela('cargo_ocupacoes', atual, { data_fim: atual.data_fim || null })
      return r
    } })
}
function estSubstituir(c) {
  cadAbrir({ titulo: 'Nova substituição', pref: 'sub', certo: 'Substituição registrada.', fim: () => estCarregar(EST.T[EST.abas.atual] && EST.T[EST.abas.atual].sel),
    campos: c ? EST_CAMPOS_SUBST.map(x => ({ cargo_id: { ...x, novo: c.cargo_id }, delegante_id: { ...x, novo: c.titular_id } })[x.k] || x) : EST_CAMPOS_SUBST, gravar: x => cadTabela('delegacoes_temporarias', null, { ...x, ativa: true }) })
}

// ── Pessoa ──────────────────────────────────────────────────────────
const estPessoaPasso = p => estLotacao(p) !== 'sem' ? null : { texto: 'O Sigabio ainda não sabe em que setor esta pessoa trabalha. Sem isso, algumas telas não abrem para ela.', acao: 'lotar', rotulo: 'Dizer onde trabalha' }
function estPessoaCorpo(p) {
  const cred = EST.cred.filter(c => c.usuario_id === p.id && ['ativo', 'agendado'].includes(c.situacao))
  return imtSec('Onde trabalha', cadLinhas(estLotacoesDe(p.id).map(l => [esc(estNome(l)), esc([l.chefia ? 'Chefia' : l.principal ? 'Principal' : '', l.desde ? 'desde ' + formatData(l.desde) : '', l.portaria, l.obs].filter(Boolean).join(' · ')),
      l.chefia ? cadBtn('setor', 'Ver o setor', ` data-sigla="${esc(l.sigla)}"`) : cadBtn('encerrar', 'Encerrar', ` data-id="${esc(l.id)}" aria-label="Encerrar a lotação em ${esc(l.sigla)}"`)]), 'Nenhum setor.')
      + `<div class="imt-docs">${estLotacao(p) !== 'sem' ? cadBtn('lotar', 'Nova lotação') : ''}</div>`)
    + imtSec('Telas liberadas por exceção', cred.length ? cadLinhas(cred.map(c => [esc(c.modulo_nome), esc(`${EST_ACESSO[c.nivel] || c.nivel}, até ${formatData(c.data_fim)}`), cadBtn('cred', 'Abrir', ` data-id="${esc(c.id)}"`)])) : '')
    + imtSec('Contato', imtDl([['E-mail', esc(p.email || '')]]) + `<div class="imt-docs">${cadLink('usuarios.html?item=' + encodeURIComponent(p.id), 'Abrir em Usuários')}</div>`)
}
async function estPessoaAcao(acao, p, botao) {
  if (acao === 'lotar') estLotar(p)
  else if (acao === 'cred') estIr('credenciamentos', botao.dataset.id)
  else if (acao === 'setor') { const s = EST.setores.find(x => x.sigla === botao.dataset.sigla); if (s) estIr('setores', s.id) }
  else if (acao === 'encerrar') {
    const l = EST.lotacoes.find(x => x.id === botao.dataset.id)
    if (!l || !(await sigucConfirmar({ titulo: 'Encerrar esta lotação?', texto: `${p.nome_completo} deixa de fazer parte de ${l.unidade_sigla} a partir de hoje.`, ok: 'Encerrar', perigo: true }))) return
    // O último dia ainda vale para o acesso: fecha ONTEM, para hoje já não contar. Criada hoje mesmo não tem ontem: sai inteira.
    if (l.data_inicio >= imtDia()) { const { error } = await db.from('usuario_lotacoes').delete().eq('id', l.id); estFeito({ error: cadErro(error) }, 'Lotação removida: tinha sido criada hoje.', p.id); return }
    estFeito(await cadTabela('usuario_lotacoes', l, { data_fim: estAntes(imtDia(), 1) }), 'Lotação encerrada.', p.id)
  }
}
function estLotar(p) {
  const temPrincipal = p && EST.lotacoes.some(l => l.usuario_id === p.id && l.principal)
  cadAbrir({ T: EST.T.pessoas, titulo: p ? 'Dizer onde trabalha' : 'Nova lotação', dentro: !!p, pref: 'lot', certo: 'Lotação registrada.', fim: () => estCarregar(p && p.id),
    campos: p ? EST_CAMPOS_LOTACAO.filter(x => x.k !== 'usuario_id').map(x => x.k === 'principal' ? { ...x, novo: !temPrincipal } : x) : EST_CAMPOS_LOTACAO,
    gravar: async x => {
      const r = await cadTabela('usuario_lotacoes', null, { usuario_id: p ? p.id : x.usuario_id, ...x, criado_por: EST.eu.id })
      return r.error && /já existe um cadastro/.test(r.error.message) ? { error: 'esta pessoa já trabalha neste setor, ou já tem um setor principal. Encerre o anterior ou desmarque “principal”.' } : r
    } })
}

// ── Acesso por setor e credenciamentos ──────────────────────────────
async function estAcessoAcao(acao, m, botao) {
  if (acao === 'dono') {
    cadAbrir({ T: EST.T.acesso, titulo: 'Dar a um setor', dentro: true, pref: 'don', campos: EST_CAMPOS_DONO, certo: 'Setor dono registrado.', fim: () => estCarregar(m.id),
      gravar: async x => { const r = await cadTabela('modulo_unidades', null, { modulo_id: m.id, ...x }); return r.error && /já existe/.test(r.error.message) ? { error: 'esta tela já é desse setor.' } : r } })
    return
  }
  const d = EST.donos.find(x => x.id === botao.dataset.id)
  if (!(await sigucConfirmar({ titulo: `Tirar ${m.nome} de ${d.unidade_sigla}?`, texto: m.exige_lotacao ? 'Quem entra nesta tela por trabalhar nesse setor perde o acesso.' : 'Hoje o acesso a esta tela é pelo perfil: nada muda até ela passar a valer por setor.', ok: 'Tirar', perigo: true }))) return
  const { error } = await db.from('modulo_unidades').delete().eq('id', d.id)
  estFeito({ error: cadErro(error) }, 'Setor retirado.', m.id)
}
function estCredCorpo(c) {
  const vivo = ['ativo', 'agendado'].includes(c.situacao), antes = EST.cred.find(x => x.id === c.renovado_de)
  return imtSec('Credenciamento', imtDl([['Tela', esc(c.modulo_nome)], ['O que pode', esc(EST_ACESSO[c.nivel] || c.nivel)], ['Vale de', esc(`${formatData(c.data_inicio)} a ${formatData(c.data_fim)}`)], ['Por quê', esc(c.justificativa)], ['Portaria', esc(c.portaria || '')], ['Concedido por', esc(c.concedido_por_nome || '')], ['Concedido em', esc(imtDataHora(c.concedido_em))],
      ['Revogado em', c.revogado_em ? esc(imtDataHora(c.revogado_em)) : ''], ['Revogado por', esc(c.revogado_por_nome || '')], ['Motivo', esc(c.revogado_motivo || '')], ['Renovação de', antes ? esc(`${formatData(antes.data_inicio)} a ${formatData(antes.data_fim)}`) : '']])
    + `<div class="imt-docs">${vivo ? (estCred(c) === 'vence' ? '' : cadBtn('renovar', 'Renovar')) + cadBtn('revogar', 'Revogar') : ''}</div>`)
}
function estCredenciar(c) {
  cadAbrir({ T: EST.T.credenciamentos, titulo: c ? 'Renovar credenciamento' : 'Conceder credenciamento', dentro: !!c, pref: 'cred', rotulo: c ? 'Renovar' : 'Conceder', certo: c ? 'Credenciamento renovado.' : 'Credenciamento concedido.', fim: estCarregar,
    campos: c ? EST_CAMPOS_CRED.filter(x => !['usuario_id', 'modulo_id'].includes(x.k)).map(x => x.k === 'nivel' ? { ...x, novo: c.nivel } : x) : EST_CAMPOS_CRED,
    gravar: ({ prazo, ...x }) => cadTabela('credenciamentos', null, { usuario_id: c ? c.usuario_id : x.usuario_id, modulo_id: c ? c.modulo_id : x.modulo_id, ...x, data_fim: estAntes(imtDia(), -Number(prazo)), concedido_por: EST.eu.id, renovado_de: c ? c.id : null }) })
}
function estCredAcao(acao, c) {
  if (acao === 'renovar') { estCredenciar(c); return }
  cadAbrir({ T: EST.T.credenciamentos, titulo: 'Revogar antes do prazo', dentro: true, perigo: true, pref: 'rev', rotulo: 'Revogar', certo: 'Credenciamento revogado.', fim: () => estCarregar(c.id), antes: `<p>${esc(c.usuario_nome)} perde o acesso a ${esc(c.modulo_nome)} agora.</p>`,
    campos: [{ k: 'motivo', r: 'Motivo', t: 'area', obr: true, linhas: 2 }],
    gravar: x => cadTabela('credenciamentos', c, { revogado_em: new Date().toISOString(), revogado_por: EST.eu.id, revogado_motivo: x.motivo }) })
}
