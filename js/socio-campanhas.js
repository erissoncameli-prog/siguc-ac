// Diagnóstico Socioeconômico, mesa: campanhas (quando, onde e com quem o questionário vai a campo). Prefixo soc.
// O app de campo só mostra campanha ABERTA a quem está na equipe dela. Ficha concluída no período ainda sobe por 15 dias.

const SOC_CARENCIA = 15
const SOC_CAMP = {
  vencida: { rotulo: 'O período acabou', dica: 'Encerre ou mude a data', urgente: true }, abrir: { rotulo: 'Para abrir', dica: 'Ninguém vê ainda' }, campo: { rotulo: 'Em campo' }, fim: { rotulo: 'Encerradas' },
}
const SOC_CAMP_COR = { vencida: 'alerta', abrir: 'info', campo: 'feito', fim: 'neutro' }
const socCampSit = k => k.situacao === 'encerrada' ? 'fim' : k.fim < socHoje() ? 'vencida' : k.situacao === 'aberta' ? 'campo' : 'abrir'
const socCampFichas = k => k.n_enviadas + k.n_devolvidas + k.n_validadas + k.n_descartadas
const socCampQuantas = k => socCampFichas(k) ? imtQtd(socCampFichas(k), 'ficha', 'fichas') : 'sem fichas'
const socCampNomes = (l, ops, todos) => { const n = Object.fromEntries(ops); return l && l.length ? l.map(x => n[x] || x).join(', ') : todos }

function socCampSec(c) {
  const l = socCamps(c.id)
  return imtSec('Campanhas', cadLinhas(l.map(k => [esc(k.nome), esc(`${socPeriodo(k)} · ${SOC_CAMP[socCampSit(k)].rotulo.toLowerCase()} · ${socCampQuantas(k)}`), cadBtn('campanha', 'Ver', ` data-p="${esc(k.id)}" aria-label="Ver a campanha ${esc(k.nome)}"`)]), 'Nenhuma campanha ainda.')
    + (c.pode_gerir && c.versao_publicada && c.ativo ? `<div class="imt-docs">${cadBtn('novacampanha', 'Nova campanha')}</div>` : ''))
}

// Período e versão não mudam depois da primeira ficha: ela foi feita com aquelas perguntas
const socCampTrava = k => k && socCampFichas(k) ? 'Já há fichas enviadas: não muda mais.' : ''
const socCampOps = k => SOC.versoes.filter(v => v.status === 'publicado' && socQ(v.instrumento_id).pode_gerir && (socQ(v.instrumento_id).ativo) && (!k || v.instrumento_id === k.inst)).map(v => [v.id, `${socQ(v.instrumento_id).codigo}, versão ${v.versao}`])
const SOC_CAMPOS_CAMP = [
  { sec: 'Campanha', k: 'nome', r: 'Nome', obr: true, largo: true, ph: 'Campanha 2027, Alto Juruá', ver: false, confere: v => v.length < 3 ? 'Dê um nome à campanha.' : '' },
  { sec: 'Campanha', k: 'questionario_id', r: 'Perguntas', t: 'escolha', obr: true, ops: socCampOps, atual: k => `${socQ(k.inst).codigo}, versão ${k.versao}`, trava: socCampTrava, dica: 'Só versões publicadas.' },
  { sec: 'Campanha', k: 'inicio', r: 'Início', t: 'data', obr: true, novo: () => socHoje(), trava: socCampTrava },
  { sec: 'Campanha', k: 'fim', r: 'Fim', t: 'data', obr: true, novo: () => socMais(socHoje(), 30), dica: `As fichas feitas até o fim ainda sobem por ${SOC_CARENCIA} dias.`, confere: (v, x, k) => v < (x.inicio || (k && k.inicio)) ? 'O fim não pode ser antes do início.' : '' },
  { sec: 'Onde', k: 'exige_municipio', r: 'O entrevistador precisa dizer o município', rf: 'Município obrigatório', t: 'sim', novo: true, largo: true },
  { sec: 'Onde', k: 'exige_uc', r: 'O entrevistador precisa dizer a Unidade de Conservação', rf: 'UC obrigatória', t: 'sim', largo: true },
  { sec: 'Onde', k: 'municipios', r: 'Municípios', t: 'marcas', ops: socMuns, dica: 'Nenhum marcado: vale para qualquer município.', ver: k => esc(socCampNomes(k.municipios, socMuns(), 'Qualquer um')) },
  { sec: 'Onde', k: 'ucs', r: 'Unidades de Conservação', t: 'marcas', ops: socUcs, dica: 'Nenhuma marcada: vale para qualquer uma.', ver: k => esc(socCampNomes(k.ucs, socUcs(), 'Qualquer uma')) },
]

function socCampMontar() {
  const criar = SOC.cat.some(c => c.pode_gerir)
  SOC.T.campanhas = cadTela({
    id: 'socc', el: document.getElementById('soc-campanhas'), acoes: document.getElementById('soc-acoes'), chave: 'siguc_socio_campanhas_tela', eu: SOC.eu, um: 'campanha', varios: 'campanhas', fem: true, buscar: 'Buscar campanha…', fichaLarga: true,
    def: { campos: { situacao: { titulo: 'Situação', valor: socCampSit, opcoes: SOC_CAMP }, quest: { titulo: 'Questionário', valor: k => k.inst, nome: k => socQ(k.inst).titulo || 'Questionário' } },
      marcas: { equipe: { rotulo: 'Sem equipe', vale: k => !k.n_aplicadores }, validar: { rotulo: 'Com fichas para validar', vale: k => k.n_enviadas > 0 } }, texto: k => [k.nome, socQ(k.inst).titulo, socQ(k.inst).codigo].join(' '), antiga: k => socCampSit(k) === 'fim' && !k.n_enviadas },
    lista: () => SOC.camps, agrupar: { situacao: 'Situação', quest: 'Questionário' }, antigas: (n, a) => a ? 'Esconder as encerradas' : `Ver as encerradas (${n})`, novo: criar ? { rotulo: 'Nova campanha', abrir: () => socCampForm() } : null,
    vazia: 'Nenhuma campanha ainda. Ela diz quando, onde e com quem o questionário vai a campo.',
    linha: k => ({ titulo: k.nome, meta: esc(`${socQ(k.inst).codigo} · ${socPeriodo(k)}`), sit: SOC_CAMP[socCampSit(k)].rotulo, nivel: SOC_CAMP_COR[socCampSit(k)], extra: socCampQuantas(k) }),
    cabeca: k => socQ(k.inst).codigo || 'Campanha', titulo: k => k.nome, sub: k => esc(socQ(k.inst).titulo || ''), sit: k => [SOC_CAMP[socCampSit(k)].rotulo, SOC_CAMP_COR[socCampSit(k)]],
    completar: async k => { if (!socQ(k.inst).pode_gerir) return { data: k }; const { data, error } = await socRpc('socio_campanha_equipe', { p_campanha: k.id }); return { data: { ...k, equipe: error ? null : data || [] } } },
    passo: socCampPasso, corpo: socCampCorpo, acao: socCampAcao,
  })
}
function socCampPasso(k) {
  if (!socQ(k.inst).pode_gerir) return null
  const s = socCampSit(k), validar = { texto: `${k.n_enviadas === 1 ? 'Uma ficha espera' : `${k.n_enviadas} fichas esperam`} a sua conferência.`, acao: 'validar', rotulo: 'Conferir as fichas' }
  if (s === 'vencida') return k.situacao === 'planejada' ? { texto: 'A data de fim passou e a campanha nunca foi aberta.', acao: 'editar', rotulo: 'Mudar o período' }
    : { texto: `Acabou em ${formatData(k.fim)}. As fichas feitas até lá sobem até ${formatData(socMais(k.fim, SOC_CARENCIA))}, mesmo com a campanha encerrada.`, acao: 'encerrar', rotulo: 'Encerrar a campanha' }
  if (s === 'fim') return k.n_enviadas ? validar : k.fim >= socHoje() ? { texto: `O período vai até ${formatData(k.fim)}: ainda dá para voltar a campo.`, acao: 'abrir', rotulo: 'Reabrir a campanha' } : { texto: 'Encerrada, e o período acabou. Para voltar a campo, crie outra campanha.' }
  if (!k.n_aplicadores) return { texto: 'Sem equipe, ninguém vê o questionário no app.', acao: 'equipe', rotulo: 'Montar a equipe' }
  if (s === 'abrir') return { texto: 'Aberta, a equipe passa a ver o questionário no app de campo.', acao: 'abrir', rotulo: 'Abrir a campanha' }
  return k.n_enviadas ? validar : null
}
function socCampCorpo(k) {
  const g = socQ(k.inst).pode_gerir, s = socCampSit(k), fichas = socCampFichas(k), c = socQ(k.inst)
  const time = (k.equipe || []).filter(p => p.na_equipe)
  const equipe = !g ? `<p class="imt-nota imt-nota-1">${imtQtd(k.n_aplicadores, 'entrevistador', 'entrevistadores')}.</p>` : !k.equipe ? '<p class="imt-erro imt-nota-1">A equipe não carregou. Abra a campanha de novo.</p>'
    : cadLinhas(time.map(p => [esc(p.nome), p.pode_aplicar ? esc(p.origem === 'acesso' ? 'De outro departamento' : 'Do departamento') : '<span class="imt-alerta">Perdeu o acesso de aplicador: não consegue enviar</span>', esc(imtQtd(p.n_fichas, 'ficha', 'fichas'))]), 'Ninguém na equipe ainda.') + (s === 'fim' ? '' : `<div class="imt-docs">${cadBtn('equipe', 'Mudar a equipe')}</div>`)
  return `<div class="imt-resto">${cadFicha(SOC_CAMPOS_CAMP, k, { titulo: 'Campanha', botoes: !g ? '' : (s === 'fim' ? '' : cadBtn('editar', 'Editar')) + (k.situacao !== 'encerrada' && !(s === 'vencida' && k.situacao === 'aberta') ? cadBtn('encerrar', 'Encerrar') : '') })}</div>
    <div class="imt-lado">${imtSec('Fichas', (fichas ? imtDl([['Para validar', k.n_enviadas], ['Devolvidas', k.n_devolvidas], ['Validadas', k.n_validadas], ['Descartadas', k.n_descartadas]].map(([r, n]) => [r, String(n)])) : '<p class="imt-nota imt-nota-1">Nenhuma chegou ainda.</p>')
      + (fichas && (c.pode_ler_fichas || g || c.pode_aplicar) ? `<div class="imt-docs">${cadBtn('fichas', 'Ver as fichas')}</div>` : ''))}${imtSec('Equipe', equipe)}</div>`
}

function socCampForm(k, inst) {
  const ops = socCampOps(k), pub = inst && socPublicada(inst)
  if (!k && !ops.length) { toast('Publique primeiro uma versão das perguntas.', 'warning'); return }
  const campos = SOC_CAMPOS_CAMP.map(c => c.k === 'questionario_id' ? { ...c, novo: pub ? pub.id : ops.length === 1 ? ops[0][0] : null } : c)
  cadAbrir({ T: SOC.T.campanhas, titulo: k ? 'Editar a campanha' : 'Nova campanha', campos, d: k, pref: 'sc', janela: 760, certo: k ? 'Campanha atualizada.' : 'Campanha criada. Agora, monte a equipe.',
    gravar: async x => {
      const v = { ...k, ...x }, dono = (SOC.versoes.find(y => y.id === v.questionario_id) || { instrumento_id: v.inst }).instrumento_id
      const { data, error } = await socRpc('socio_salvar_campanha', { p_id: k ? k.id : null, p_instrumento: dono, p_questionario: v.questionario_id, p_nome: v.nome, p_inicio: v.inicio, p_fim: v.fim, p_exige_municipio: !!v.exige_municipio, p_exige_uc: !!v.exige_uc, p_municipios: v.municipios || [], p_ucs: v.ucs || [] })
      return { id: data, error }
    },
    fim: async id => { if (SOC.abas.atual !== 'campanhas') await SOC.abas.ir('campanhas'); socCarregar(id) } })
}
async function socCampAcao(acao, k, botao) {
  if (acao === 'editar') socCampForm(k)
  else if (acao === 'equipe') socCampEquipe(k)
  else if (acao === 'fichas') socVerFichas({ campanha: k.id })
  else if (acao === 'validar') socVerFichas({ campanha: k.id, situacao: 'enviada' })
  else {
    const abre = acao === 'abrir'
    if (!(await sigucConfirmar(abre ? { titulo: `Abrir ${k.nome}?`, texto: `${imtQtd(k.n_aplicadores, 'pessoa passa', 'pessoas passam')} a ver o questionário no app, até ${formatData(k.fim)}.`, ok: 'Abrir' }
      : { titulo: `Encerrar ${k.nome}?`, texto: `Ninguém começa entrevista nova. As já concluídas no período ainda sobem por ${SOC_CARENCIA} dias.`, ok: 'Encerrar', perigo: true }))) return
    if (await imtGravar(botao, () => socRpc('socio_situacao_campanha', { p_id: k.id, p_situacao: abre ? 'aberta' : 'encerrada' }), abre ? 'Campanha aberta.' : 'Campanha encerrada.')) socCarregar(k.id)
  }
}
function socCampEquipe(k) {
  if (!k.equipe) { toast('A equipe não carregou. Abra a campanha de novo.', 'warning'); return }
  const pode = k.equipe.filter(p => p.pode_aplicar || p.na_equipe)
  if (!pode.length) { toast('Ninguém é aplicador deste questionário. Dê o papel a alguém, na ficha dele.', 'warning'); return }
  cadAbrir({ T: SOC.T.campanhas, titulo: 'Equipe da campanha', dentro: true, pref: 'se', certo: 'Equipe atualizada.', campos: [{ k: 'quem', r: 'Quem entrevista', t: 'marcas', novo: pode.filter(p => p.na_equipe).map(p => p.usuario_id), ops: pode.map(p => [p.usuario_id, p.nome + (p.pode_aplicar ? '' : ' (perdeu o acesso)')]), dica: 'Só aparecem os aplicadores do questionário. Tirar da equipe não apaga as fichas da pessoa.' }],
    gravar: async x => {
      const muda = pode.filter(p => p.na_equipe !== x.quem.includes(p.usuario_id))
      if (!muda.length) return { error: { message: 'ninguém entrou nem saiu.' } }
      let feitos = 0
      for (const p of muda) {
        const { error } = await socRpc('socio_definir_aplicador', { p_campanha: k.id, p_usuario: p.usuario_id, p_incluir: !p.na_equipe })
        if (error) return { error: { message: `${p.nome}: ${error.message}${feitos ? ' Uma parte já foi gravada: feche e confira.' : ''}` } }
        feitos++
      }
      return { id: k.id }
    }, fim: () => socCarregar(k.id) })
}
