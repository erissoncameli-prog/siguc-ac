// Nova senha pelo link do e-mail (pages/redefinir-senha-pesquisador.html)
let _recoveryReady = false
const mostrarEstado = id => ['estado-loading', 'estado-erro', 'estado-form', 'estado-sucesso'].forEach(s => { $(s).hidden = s !== id })
const _hash = new URLSearchParams(location.hash.slice(1))   // lido antes de o cliente limpar o endereço

ptPronto.then(async () => {
  // Logo depois do createClient: o PASSWORD_RECOVERY sai uma vez só, quando o cliente lê o link
  db.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') { _recoveryReady = true; mostrarEstado('estado-form') } })
  // Link vencido: com outra conta aberta no navegador, o formulário trocaria a senha dela
  if (_hash.get('error')) return mostrarEstado('estado-erro')
  if (_hash.get('type') === 'recovery' && _hash.get('access_token')) return setTimeout(() => { if (!_recoveryReady) mostrarEstado('estado-form') }, 1200)
  const { data: { session } } = await db.auth.getSession()
  if (session) mostrarEstado('estado-form'); else setTimeout(() => { if (!_recoveryReady) mostrarEstado('estado-erro') }, 1500)
}).catch(() => mostrarEstado('estado-erro'))

$('form-senha').addEventListener('submit', async ev => {
  ev.preventDefault(); ptCaixa('msg-erro', '')
  const nova = $('nova-senha').value, falta = ptSenhaFalta(nova)
  if (!ptErros([falta.length && ['nova-senha', 'Falta ' + falta.join(', ') + '.'], !falta.length && nova !== $('conf-senha').value && ['conf-senha', 'As senhas estão diferentes.']])) return
  const volta = ptEspera($('btn-salvar'), 'Salvando…')
  const { error } = await db.auth.updateUser({ password: nova }).catch(e => ({ error: e }))
  if (error) { ptCaixa('msg-erro', /different/i.test(error.message) ? 'A senha nova precisa ser diferente da anterior.' : 'Não foi possível salvar. Peça outro link e tente de novo.'); return volta() }
  await db.auth.signOut({ scope: 'global' })   // senha trocada: ninguém continua com a antiga
  mostrarEstado('estado-sucesso')
})
