// Frota — motoristas na mesa (2ª aba de Veículos e Motoristas; página e veículos em js/frota-veiculos.js). Prefixo fmo. O app do motorista é js/frota-motorista.js.

const FMO_SITUACAO = { ativo: 'Ativo', ferias: 'Férias', afastado: 'Afastado', inativo: 'Inativo' }
const FMO_VINCULO = { servidor: 'Servidor', terceirizado: 'Terceirizado' }
const FMO_PENDENCIA = {
  vencido: { rotulo: 'Habilitação vencida', curto: 'Vencidas', dica: 'Não podem ser escalados', urgente: true },
  acesso:  { rotulo: 'Sem acesso ao app', curto: 'Sem acesso', dica: 'Não registram a viagem', urgente: true },
  perto:   { rotulo: 'Habilitação a vencer', curto: 'A vencer', dica: 'Nos próximos 30 dias' },
  dados:   { rotulo: 'Falta a habilitação', curto: 'Faltam dados' },
  ok:      { rotulo: 'Em dia' },
  fora:    { rotulo: 'Inativos e retirados' },
}
const FMO_APP = 'instalar-frota.html'

// ── Regras ──────────────────────────────────────────────────────────
// Vale a que vence primeiro: a de carro ou a de barco
const fmoHabil = m => [['CNH', m.cnh_validade], ['Habilitação fluvial', m.habilitacao_fluvial_validade]].filter(([, d]) => d).sort((a, b) => a[1].localeCompare(b[1]))[0]
function fmoPendencia(m) {
  if (!m.ativo || m.status === 'inativo') return 'fora'
  const h = fmoHabil(m), s = h && frmVencendo(h[1])
  return s === 'vencido' ? 'vencido' : !m.usuario_id && m.status === 'ativo' ? 'acesso' : s === 'perto' ? 'perto' : h ? 'ok' : 'dados'
}
const fmoFrase = m => { const h = fmoHabil(m); return h ? `${h[0]}: ${frmVence(h[1]).toLowerCase()}` : m.cnh_numero || m.habilitacao_fluvial ? 'Falta a validade da habilitação' : 'Habilitação não informada' }
const FMO_COR = { vencido: 'erro', acesso: 'erro', perto: 'alerta', dados: 'alerta', ok: 'feito', fora: 'neutro' }
const fmoSemAcesso = () => FVE.motoristas.filter(m => m.ativo && m.status === 'ativo' && !m.usuario_id)

const fmoDef = {
  campos: {
    pendencia: { titulo: 'O que fazer', valor: fmoPendencia, opcoes: FMO_PENDENCIA },
    status: { titulo: 'Situação', valor: m => m.status, opcoes: Object.fromEntries(cadPares(FMO_SITUACAO).map(([k, r]) => [k, { rotulo: r }])) },
    vinculo: { titulo: 'Vínculo', valor: m => m.vinculo, opcoes: Object.fromEntries(cadPares(FMO_VINCULO).map(([k, r]) => [k, { rotulo: r }])) },
    setor: { titulo: 'Setor', valor: m => m.setor_id, nome: m => fveSetor(m.setor_id).sigla || 'Setor desativado', sem: 'Sem setor', todos: 'Todos' },
  },
  texto: m => [m.nome, m.matricula, fveSetor(m.setor_id).sigla].join(' '),
  antiga: m => fmoPendencia(m) === 'fora',
}

// ── Campos ──────────────────────────────────────────────────────────
const FMO_Q = 'Quem é', FMO_H = 'Habilitação', FMO_A = 'Acesso ao app'
// conta já usada por outro motorista não aparece: cada conta é de um só
const fmoOpContas = m => { const usadas = new Set(FVE.motoristas.filter(x => x.usuario_id && x.id !== (m && m.id)).map(x => x.usuario_id)); return FVE.contas.filter(c => !usadas.has(c.id)).map(c => [c.id, c.nome_completo]) }
const FMO_CONTA = { k: 'usuario_id', r: 'Conta no SIGUC', t: 'escolha', vazio: 'Não tem', ops: fmoOpContas, atual: m => (m.conta && m.conta.nome_completo) || 'Conta não encontrada' }
const fmoCpf = (v, _, m) => !v || (m && m.cpf === v) || v.replace(/\D/g, '').length === 11 ? '' : 'O CPF tem 11 números.'
const FMO_CAMPOS = [
  { sec: FMO_Q, k: 'nome', r: 'Nome completo', obr: true, largo: true, ver: false },
  { sec: FMO_Q, k: 'cpf', r: 'CPF', ph: '000.000.000-00', dica: 'É o login no app de quem não tem e-mail.', confere: fmoCpf },
  { sec: FMO_Q, k: 'telefone', r: 'Telefone', t: 'tel', ph: '(68) 9…', ver: m => frmTelefone(m.telefone) },
  { sec: FMO_Q, k: 'vinculo', r: 'Vínculo', t: 'escolha', obr: true, novo: 'servidor', ops: cadPares(FMO_VINCULO) },
  { sec: FMO_Q, k: 'matricula', r: 'Matrícula' },
  { sec: FMO_Q, k: 'setor_id', r: 'Setor', t: 'escolha', vazio: 'Sem setor', ops: () => fveOpSetores(), atual: m => fveSetor(m.setor_id).sigla || 'Setor desativado' },
  { sec: FMO_Q, k: 'status', r: 'Situação', t: 'escolha', obr: true, novo: 'ativo', ops: cadPares(FMO_SITUACAO), dica: 'De férias ou afastado não é escalado.' },
  { sec: FMO_H, k: 'cnh_numero', r: 'Número da CNH' },
  { sec: FMO_H, k: 'cnh_categoria', r: 'Categoria', t: 'escolha', vazio: 'Não informada', ops: ['A', 'B', 'AB', 'C', 'D', 'E', 'AC', 'AD', 'AE'].map(x => [x, x]) },
  { sec: FMO_H, k: 'cnh_validade', r: 'Validade da CNH', t: 'data' },
  { sec: FMO_H, k: 'portaria_autorizacao', r: 'Portaria de autorização', ph: 'Portaria nº …' },
  { sec: FMO_H, k: 'habilitacao_fluvial', r: 'Habilitação fluvial', ph: 'Arrais ou motonauta: número' },
  { sec: FMO_H, k: 'habilitacao_fluvial_validade', r: 'Validade da fluvial', t: 'data' },
  { sec: FMO_H, k: 'observacoes', r: 'Observações', t: 'area' },
  { sec: FMO_A, ...FMO_CONTA, ver: false, largo: true, dica: 'É com ela que a pessoa entra no app. Trocar muda quem entra como este motorista.' },
  { sec: FMO_A, so: 'novo', k: 'acesso', r: 'Se não tem conta, criar o acesso ao salvar', t: 'sim', novo: true, largo: true, dica: 'O login é o CPF. A senha provisória aparece na tela e é trocada na primeira entrada.' },
]

function fmoTela(el, acoes, eu) {
  return cadTela({
    id: 'fmo', el, acoes, chave: 'siguc_frota_motoristas_tela', eu, um: 'motorista', varios: 'motoristas', buscar: 'Buscar nome, matrícula ou setor…',
    def: fmoDef, lista: () => FVE.motoristas, agrupar: { pendencia: 'O que fazer', status: 'Situação' }, novo: FVE.edita ? { rotulo: 'Novo motorista', abrir: fmoNovo } : null,
    antigas: (n, aberto) => aberto ? 'Esconder os inativos e retirados' : `Ver os inativos e retirados (${n})`,
    pe: () => {
      const n = FVE.edita ? fmoSemAcesso().length : 0
      return `<div class="imt-pe-texto">${n ? `<p>${n === 1 ? '1 motorista ativo está' : `${n} motoristas ativos estão`} sem acesso ao app.</p><button type="button" class="btn btn-sm btn-secondary" data-fmo-todos>${bico('key')} Criar ${n === 1 ? 'o acesso' : 'todos os acessos'}</button>` : ''}<p><a class="imt-link" href="${FMO_APP}" target="_blank" rel="noopener">Página para instalar o app do motorista</a></p></div>`
    },
    linha: m => ({ titulo: m.nome, meta: esc([FMO_VINCULO[m.vinculo], fveSetor(m.setor_id).sigla].filter(Boolean).join(' · ')), sit: fmoPendencia(m) === 'acesso' ? 'Sem acesso ao app' : fmoPendencia(m) === 'fora' ? (m.ativo ? 'Inativo' : 'Retirado do cadastro') : fmoFrase(m), nivel: FMO_COR[fmoPendencia(m)], extra: m.status === 'ativo' ? '' : esc(FMO_SITUACAO[m.status]) }),
    titulo: m => m.nome, sub: m => esc([FMO_VINCULO[m.vinculo], m.matricula && 'matrícula ' + m.matricula, fveSetor(m.setor_id).sigla].filter(Boolean).join(' · ')), sit: m => [FMO_PENDENCIA[fmoPendencia(m)].rotulo, FMO_COR[fmoPendencia(m)]],
    foto: m => FVE.edita ? cadFotoHTML({ nome: m.nome }) : '', aoDesenhar: f => { const m = FVE.T.motoristas.det; if (FVE.edita) cadFotoLigar(f, { url: m.foto_url, certo: m.usuario_id ? '' : 'Foto trocada.' }, b => fmoFoto(m, b), () => fveCarregar(m.id)) },
    passo: fmoPasso, corpo: fmoCorpo, acao: fmoAcao, clique: ev => { if (ev.target.closest('[data-fmo-todos]')) fmoTodosAcessos() },
  })
}

// ── Ficha ───────────────────────────────────────────────────────────
function fmoPasso(m) {
  const p = fmoPendencia(m), so = (texto, acao, rotulo) => FVE.edita ? { texto, acao, rotulo } : { texto }
  if (p === 'fora') return m.ativo ? null : so('Fora do cadastro: não é escalado nem aparece nas listas. O histórico continua guardado.', 'voltar', 'Trazer de volta')
  if (p === 'vencido' || p === 'perto') return so(`${fmoFrase(m)}. ${p === 'vencido' ? 'Até renovar, não pode ser escalado.' : 'Depois de renovar, registre a nova data.'}`, 'habilitacao', 'Registrar a nova validade')
  if (p === 'acesso') return so('Sem acesso, a pessoa não registra a saída, a chegada nem os abastecimentos.', 'acesso', 'Dar acesso ao app')
  if (p === 'dados') return so('Com a validade da habilitação, o SIGUC avisa antes de vencer e impede escalar quem está com ela vencida.', 'habilitacao', 'Informar a habilitação')
  return null
}
function fmoCorpo(m) {
  const e = FVE.edita, conta = !m.usuario_id ? 'Sem acesso' : m.conta && m.conta.ativo === false ? 'Conta desativada' : `Entra com ${/@motoristas\.siguc\.local$/.test((m.conta || {}).email || '') ? 'o CPF' : (m.conta || {}).email || 'a conta do SIGUC'}`
  const seus = [...FVE.veiculos.filter(v => v.ativo && v.motorista_padrao_id === m.id).map(v => [esc(fveNome(v)), `${esc(v.placa)} · vinculado`, cadBtn('veiculo', 'Ver', ` data-id="${esc(v.id)}" aria-label="Ver ${esc(v.placa)}"`)])]
  return cadFicha(FMO_CAMPOS, m, { titulo: FMO_Q, mais: { [FMO_A]: [['Situação', esc(conta)]] },
    botoes: e ? cadBtn('editar', 'Editar') + (!m.usuario_id && fmoPendencia(m) !== 'acesso' && m.ativo ? cadBtn('acesso', 'Dar acesso ao app') : '') + (m.usuario_id && ['super_admin', 'gestor'].includes(appState.perfil) ? cadLink(`usuarios.html?item=${m.usuario_id}`, 'Ver a conta').replace('<a ', '<a target="_top" ') : '') + (m.foto_url ? cadBtn('tirar-foto', 'Tirar a foto') : '') + (m.ativo ? cadBtn('retirar', 'Retirar do cadastro') : '') : '' })
    + imtSec('Veículos', cadLinhas(seus, 'Nenhum veículo vinculado.'))
}

// ── Ações ───────────────────────────────────────────────────────────
function fmoNovo() {
  let cred = null
  cadAbrir({ T: FVE.T.motoristas, titulo: 'Novo motorista', campos: FMO_CAMPOS, pref: 'mot', janela: 720, certo: 'Motorista cadastrado.',
    gravar: async ({ acesso, ...x }) => {
      const r = await cadTabela('frota_motoristas', null, x)
      if (r.error || x.usuario_id || !acesso) return r
      cred = await cadServidor('gerar-login-motorista', { motorista_id: r.id })
      return cred.error ? { id: r.id, aviso: `Cadastrado, mas o acesso ao app não foi criado: ${cred.error.message}` } : r
    },
    fim: id => { if (cred && !cred.error) cadAcessos([cred]); fveCarregar(id) } })
}
async function fmoAcao(acao, m, botao) {
  const T = FVE.T.motoristas, comum = { T, pref: 'mot', fim: () => fveCarregar(m.id) }
  if (acao === 'editar') cadAbrir({ ...comum, titulo: 'Editar o cadastro', campos: FMO_CAMPOS, d: m, certo: 'Cadastro atualizado.', gravar: x => cadTabela('frota_motoristas', m, x) })
  else if (acao === 'habilitacao') cadAbrir({ ...comum, titulo: 'Habilitação', campos: FMO_CAMPOS.filter(c => c.sec === FMO_H && c.t !== 'area'), d: m, certo: 'Habilitação atualizada.', gravar: x => cadTabela('frota_motoristas', m, x) })
  else if (acao === 'veiculo') fveIr('veiculos', botao.dataset.id)
  else if (acao === 'voltar') fveFeito(await cadTabela('frota_motoristas', m, { ativo: true }), 'Motorista de volta ao cadastro.', m.id)
  else if (acao === 'retirar') fveRetirar({ tabela: 'frota_motoristas', coluna: 'motorista_id', d: m, nome: m.nome, certo: `Motorista retirado do cadastro.${m.usuario_id ? ' A conta no SIGUC continua: para encerrar, use Usuários.' : ''}`, depois: () => fveCarregar() })
  else if (acao === 'tirar-foto') { if (await sigucConfirmar({ titulo: 'Tirar a foto?', texto: 'No lugar dela aparecem as iniciais do nome.', ok: 'Tirar', perigo: true })) fveFeito(await fmoFoto(m, null), 'Foto retirada.', m.id) }
  else if (acao === 'acesso') {
    let cred = null
    const semConta = ['usuario_id', x => !x]
    cadAbrir({ ...comum, dentro: true, titulo: 'Dar acesso ao app', rotulo: 'Dar acesso', certo: 'Acesso liberado.', campos: [
      { ...FMO_CONTA, r: 'A pessoa já tem conta no SIGUC?', vazio: 'Não: criar uma agora', obr: false, ops: () => fmoOpContas(m), dica: 'Se já tem, escolha o nome: ela entra no app com a mesma senha.' },
      { k: 'email', r: 'E-mail', t: 'email', se: semConta, dica: m.cpf ? 'Em branco, o login é o CPF do cadastro.' : 'Sem CPF no cadastro, o e-mail é obrigatório.', confere: v => !v && !m.cpf ? 'Informe o e-mail ou, antes, o CPF no cadastro.' : v && FVE.contas.some(c => (c.email || '').toLowerCase() === v.toLowerCase()) ? 'Este e-mail já é de uma conta do SIGUC. Escolha a pessoa na lista de cima.' : '' },
      { k: 'senha_temp', r: 'Senha provisória', se: semConta, dica: 'Em branco, o sistema cria uma. É trocada na primeira entrada.', confere: v => v && v.length < 6 ? 'A senha provisória precisa de 6 letras ou números.' : '' }],
      gravar: async ({ usuario_id, ...x }) => {
        if (usuario_id) return cadTabela('frota_motoristas', m, { usuario_id })
        cred = await cadServidor('gerar-login-motorista', { motorista_id: m.id, ...x })
        return cred.error ? cred : {}
      }, fim: () => { if (cred) cadAcessos([cred]); fveCarregar(m.id) } })
  }
}
// Quem tem conta: a foto é a da conta e vale em todos os apps. Sem conta: fica só no cadastro do motorista.
async function fmoFoto(m, blob) {
  if (m.usuario_id) return cadFotoDaConta(m.usuario_id, blob)
  let url = null
  if (blob) {
    const caminho = `${m.id}/${Date.now()}.jpg`, { error } = await db.storage.from('frota-motoristas').upload(caminho, blob, { contentType: 'image/jpeg' })
    if (error) return { error }
    url = db.storage.from('frota-motoristas').getPublicUrl(caminho).data.publicUrl
  }
  return cadTabela('frota_motoristas', m, { foto_url: url })
}
async function fmoTodosAcessos() {
  const l = fmoSemAcesso(), sem = l.filter(m => !m.cpf).length
  if (!(await sigucConfirmar({ titulo: 'Criar acesso ao app', texto: `${l.length === 1 ? '1 motorista vai' : `${l.length} motoristas vão`} receber acesso pelo CPF, com senha provisória criada pelo sistema.${sem ? `\n\n${imtQtd(sem, 'está', 'estão')} sem CPF no cadastro e ${sem === 1 ? 'fica' : 'ficam'} de fora.` : ''}`, ok: 'Criar' }))) return
  const r = await cadServidor('gerar-login-motorista', { lote: true })
  if (r.error) { toast('Os acessos não foram criados: ' + r.error.message, 'error'); return }
  cadAcessos(r.resultados || [], r.erros || [])
  fveCarregar()
}
