// ── SIGUC — senha uma vez por sessão, motivo quando muda algo já gravado (Qualidade da Água e Patrimônio) ──
// A senha é conferida num cliente Supabase ISOLADO (persistSession: false): entrar por ele carimba
// auth.mfa_amr_claims do mesmo usuário, e é isso que o banco confere (agua_reauth_valida, 8 horas). A trava é
// sempre a do banco; o que fica no navegador só evita perguntar de novo.
//
//   const r = await reautenticar({ motivo: 'lançar este laudo', justificativa: false })
//   if (!r) return                       // desistiu
//   ...p_justificativa: r.justificativa
//
// justificativa: false = ação que só acrescenta; com a senha já conferida, nem abre a janela.
// mudancas: ['pH: de 6,8 para 7,0'] = mostrado em cima do campo do motivo.
// sempre: true = assinatura (Patrimônio): pede a senha toda vez, mesmo com a da sessão valendo. O banco exige uma dos últimos 5 minutos.

const REAUT_HORAS = 8, REAUT_CHAVE = 'siguc_reaut'
let _reautClienteIsolado = null
let _reautResolve = null

function _reautCliente() {
  return _reautClienteIsolado ||= supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

function _reautSenhaVale() {
  try {
    const r = JSON.parse(sessionStorage.getItem(REAUT_CHAVE))
    return !!r && r.uid === appState.usuario?.id && Date.now() < r.ate
  } catch (e) { return false }
}
function _reautGuardar() {
  try { sessionStorage.setItem(REAUT_CHAVE, JSON.stringify({ uid: appState.usuario?.id, ate: Date.now() + REAUT_HORAS * 3600e3 })) } catch (e) {}
}
// O banco disse que a senha venceu: a próxima gravação pergunta de novo.
function reautenticarEsquecer() { try { sessionStorage.removeItem(REAUT_CHAVE) } catch (e) {} }

function _reautMontarModal() {
  if (document.getElementById('reaut-overlay')) return
  const el = document.createElement('div')
  el.id = 'reaut-overlay'
  el.className = 'modal-overlay reaut'
  el.innerHTML = `
    <form class="modal" onsubmit="_reautConfirmar(); return false">
      <div class="modal-header">
        <div class="modal-title" id="reaut-titulo"></div>
        <button type="button" class="modal-close" onclick="_reautCancelar()" aria-label="Fechar">${bico('x')}</button>
      </div>
      <div class="modal-body">
        <p id="reaut-motivo" class="reaut-txt"></p>
        <ul id="reaut-mudancas" class="reaut-mudancas"></ul>
        <div class="form-group" id="reaut-bloco-senha">
          <label class="form-label" for="reaut-senha">Sua senha <span class="obrig">*</span></label>
          <input class="form-control" id="reaut-senha" type="password" autocomplete="current-password">
          <div class="form-hint" id="reaut-dica"></div>
        </div>
        <div class="form-group" id="reaut-bloco-just">
          <label class="form-label" for="reaut-justificativa">Por que mudou? <span class="obrig">*</span></label>
          <textarea class="form-control" id="reaut-justificativa" rows="2" placeholder="Pelo menos 20 letras. Fica no histórico."></textarea>
        </div>
        <div id="reaut-erro" class="reaut-erro" role="alert" hidden></div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick="_reautCancelar()">Cancelar</button>
        <button type="submit" class="btn btn-primary" id="reaut-btn-confirmar">Confirmar</button>
      </div>
    </form>`
  document.body.appendChild(el)
}

function reautenticar({ motivo = 'confirmar esta alteração', justificativa = true, mudancas = [], sempre = false } = {}) {
  const pedeSenha = sempre || !_reautSenhaVale()
  if (!pedeSenha && !justificativa) return Promise.resolve({ justificativa: null })

  _reautMontarModal()
  const el = id => document.getElementById(id)
  el('reaut-titulo').textContent = justificativa ? 'Confirmar alteração' : 'Confirme que é você'
  el('reaut-motivo').textContent = mudancas.length ? 'Você vai mudar o que já estava gravado:' : `Para ${motivo}.`
  el('reaut-mudancas').innerHTML = mudancas.slice(0, 8).map(m => `<li>${esc(m)}</li>`).join('') + (mudancas.length > 8 ? `<li>e mais ${mudancas.length - 8}</li>` : '')
  el('reaut-bloco-senha').hidden = !pedeSenha
  el('reaut-dica').textContent = sempre ? 'A senha vale como a sua assinatura.' : `Uma vez por sessão de trabalho. Não será pedida de novo nesta aba pelas próximas ${REAUT_HORAS} horas.`
  el('reaut-bloco-just').hidden = !justificativa
  el('reaut-senha').value = el('reaut-justificativa').value = ''
  el('reaut-erro').hidden = true
  el('reaut-overlay').classList.add('aberto')
  // Quem já está digitando num campo não perde o foco: a justificativa caía dentro da senha.
  setTimeout(() => {
    if (!/^reaut-(senha|justificativa)$/.test(document.activeElement?.id || '')) el(pedeSenha ? 'reaut-senha' : 'reaut-justificativa').focus()
  }, 80)
  return new Promise(resolve => { _reautResolve = resolve })
}

function _reautFechar(resposta) {
  document.getElementById('reaut-overlay')?.classList.remove('aberto')
  const r = _reautResolve
  _reautResolve = null
  r?.(resposta)
}
function _reautCancelar() { _reautFechar(null) }

async function _reautConfirmar() {
  const el = id => document.getElementById(id)
  const erro = t => { el('reaut-erro').textContent = t; el('reaut-erro').hidden = false }
  const pedeSenha = !el('reaut-bloco-senha').hidden, pedeJust = !el('reaut-bloco-just').hidden
  const senha = el('reaut-senha').value, justificativa = el('reaut-justificativa').value.trim()
  el('reaut-erro').hidden = true
  if (pedeSenha && !senha) return erro('Informe a senha.')
  if (pedeJust && justificativa.length < 20) return erro('Escreva o motivo com pelo menos 20 letras.')

  const soltar = btnEspera(el('reaut-btn-confirmar'))
  try {
    if (pedeSenha) {
      const email = appState.usuario?.email
      if (!email) return erro('Sessão inválida. Entre de novo no Sigabio.')
      const { error } = await _reautCliente().auth.signInWithPassword({ email, password: senha })
      if (error) return erro(/fetch|network|load failed/i.test(error.message || '') ? 'Sem internet para conferir a senha. Tente de novo.' : 'Senha incorreta.')
      _reautGuardar()
    }
    _reautFechar({ justificativa: justificativa || null })
  } catch (e) {
    erro(e.message || 'Não foi possível confirmar.')
  } finally { soltar() }
}
