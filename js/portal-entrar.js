// Entrada do pesquisador (pages/login-pesquisador.html). Quem já está dentro vai direto; ?next=pesquisa volta para o pedido.
const _q = new URLSearchParams(location.search)
const irParaDentro = () => location.replace(_q.get('next') === 'pesquisa' ? 'pesquisa-publica.html' : 'portal-pesquisador.html')
if (_q.get('msg') === 'sem_conta') ptCaixa('erro-msg', 'Esta conta não tem cadastro de pesquisador ativo. Crie a sua conta ou fale com a SEMA.')

ptPronto.then(async () => {
  const { data: { session } } = await db.auth.getSession()
  if (!session) return
  const { data } = await db.from('pesquisadores').select('id,ativo').eq('user_id', session.user.id).maybeSingle()
  if (data?.ativo) irParaDentro()
}).catch(() => {})

// A conta nasce no cadastro; a linha em pesquisadores, no 1º login depois do e-mail confirmado
async function contaDe(user) {
  const { data, error } = await db.from('pesquisadores').select('id,ativo').eq('user_id', user.id).maybeSingle()
  if (error) throw error
  if (data) return data
  const m = user.user_metadata || {}
  if (!m.nome_completo) return null
  const linha = { user_id: user.id, email: user.email, nome_completo: m.nome_completo }
  for (const c of ['cpf', 'telefone', 'instituicao', 'titulacao', 'area_formacao', 'especialidade', 'lattes', 'rg']) linha[c] = m[c] || null
  const nova = await db.from('pesquisadores').insert(linha).select('id,ativo').single()
  if (nova.error && !nova.error.code) throw nova.error   // sem código do banco = queda de rede, não "sem cadastro"
  return nova.error ? null : nova.data
}

$('form-entrar').addEventListener('submit', async ev => {
  ev.preventDefault(); ptCaixa('erro-msg', '')
  const email = $('inp-email').value.trim(), password = $('inp-senha').value
  if (!ptErros([!ptEmailOk(email) && ['inp-email', 'Escreva o seu e-mail.'], !password && ['inp-senha', 'Escreva a senha.']])) return
  const volta = ptEspera($('btn-entrar'), 'Entrando…')
  try {
    await ptPronto
    const { data, error } = await db.auth.signInWithPassword({ email, password })
    if (error) {
      const m = error.message || ''
      ptCaixa('erro-msg', /not confirmed/i.test(m) ? 'Falta confirmar o e-mail. Abra o link que enviamos quando você criou a conta.' : /too many|rate limit/i.test(m) ? 'Muitas tentativas. Espere alguns minutos.' : /fetch|network|load failed/i.test(m) ? 'Sem conexão. Tente de novo.' : 'E-mail ou senha não conferem.')
      return volta()
    }
    const conta = await contaDe(data.user)
    if (!conta?.ativo) {
      await db.auth.signOut({ scope: 'local' })
      ptCaixa('erro-msg', conta ? 'Esta conta está desativada. Fale com a SEMA.' : 'Não há cadastro de pesquisador neste e-mail. Crie a sua conta.')
      return volta()
    }
    try { await db.rpc('vincular_pesquisas_por_email') } catch (_) { /* pedidos antigos, sem conta: tenta de novo no próximo login */ }
    irParaDentro()
  } catch (_) { ptCaixa('erro-msg', 'Não foi possível entrar agora. Tente de novo.'); volta() }
})

function verSenha(sim) {
  $('ver-entrar').hidden = sim; $('ver-senha').hidden = !sim; ptCaixa('rec-err', ''); $('rec-ok').hidden = true
  if (sim) $('rec-email').value = $('inp-email').value
  $(sim ? 'rec-email' : 'inp-email').focus()
}
$('btn-recuperar').addEventListener('click', () => verSenha(true))
$('btn-voltar').addEventListener('click', () => verSenha(false))
$('form-recuperar').addEventListener('submit', async ev => {
  ev.preventDefault(); ptCaixa('rec-err', ''); $('rec-ok').hidden = true
  const email = $('rec-email').value.trim()
  if (!ptErros([!ptEmailOk(email) && ['rec-email', 'Escreva o e-mail da sua conta.']])) return
  const volta = ptEspera($('btn-rec'), 'Enviando…')
  try {
    await ptPronto
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/pages/redefinir-senha-pesquisador.html' })
    if (error) throw error
    $('rec-ok').hidden = false
  } catch (e) { ptCaixa('rec-err', /rate|seconds|too many/i.test(e?.message || '') ? 'Já enviamos um link há pouco. Espere alguns minutos.' : 'Não foi possível enviar agora. Tente de novo.') }
  volta()
})
