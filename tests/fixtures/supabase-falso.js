// ── Supabase falso genérico para abrir QUALQUER tela de mesa nos testes ──
// Usado por tests/visual-casca.test.js (Parte 0 do plano docs/visual/plano.md).
// Injetado com page.addInitScript(path) ANTES dos scripts da página; o CDN do
// supabase-js é bloqueado no teste, senão o cliente real sobrescreve este.
//
// Regra: TODA chamada devolve algo válido e vazio, para a casca (menu + topo)
// sempre desenhar. Nunca simula dado — quem precisa de dado escreve stub próprio.
//   from('usuarios')...single()  → o usuário de teste (super_admin)
//   from('pesquisadores')...single() → a mesma pessoa, com conta ativa
//   ...single() / maybeSingle()  → null
//   qualquer consulta            → []  (count 0)
//   rpc(...)                     → null (as telas são fail-open); nivel_efetivo → 'editar', pode_* → true
//   auth.getSession/getUser      → sessão do usuário de teste
//   storage getPublicUrl/sign    → endereço vazio
// O objeto é um Proxy: método que não existe aqui continua encadeável.
// window.__LOGOS = { governo_url, secretaria_url } → o cadastro de Configurações › Logos
// window.__SEM_SESSAO = true → ninguém entrou · window.__AO_PEDIR(nome) → avisa cada tabela ou função pedida
;(function () {
  const USUARIO = window.__USUARIO_TESTE || {
    id: '00000000-0000-4000-8000-000000000001', nome_completo: 'Pessoa de Teste',
    email: 'teste@exemplo.invalid', perfil: 'super_admin', ativo: true, telefone: null, foto_url: null,
  }
  window.loadEnv = () => Promise.resolve({ supabaseUrl: 'http://supabase.falso', supabaseKey: 'chave-falsa' })

  const sessao = { user: { id: USUARIO.id, email: USUARIO.email }, access_token: 'token-falso', expires_at: 4102444800 }

  function dadosDe(caminho) {
    const p = caminho.join('.')
    if (p.startsWith('auth.')) {
      if (p.includes('onAuthStateChange')) return { subscription: { unsubscribe() {} } }
      if (p.includes('getSession') || p.includes('refreshSession')) return { session: window.__SEM_SESSAO ? null : sessao }
      if (p.includes('getUser')) return { user: window.__SEM_SESSAO ? null : sessao.user }
      return {}
    }
    if (p.startsWith('storage.')) {
      if (/\.list$/.test(p)) return []
      return { publicUrl: '', signedUrl: '', path: '' }
    }
    const unico = /\.(single|maybeSingle)$/.test(p)
    if (unico && caminho[0] === 'from:config_sistema' && window.__LOGOS) return { dados: { logos: window.__LOGOS }, logos: window.__LOGOS }
    if (unico) return caminho[0] === 'from:usuarios' || caminho[0] === 'from:pesquisadores' ? USUARIO : null
    if (caminho[0] && caminho[0].startsWith('rpc:')) {
      const fn = caminho[0].slice(4)
      if (fn === 'nivel_efetivo') return 'editar'          // telas que conferem o módulo antes de desenhar
      if (/^pode_(ver|editar)$/.test(fn)) return true
      return null
    }
    if (caminho[0] && caminho[0].startsWith('functions')) return null
    return []
  }

  function no(caminho) {
    const alvo = function () {}
    return new Proxy(alvo, {
      get(_, k) {
        if (typeof k === 'symbol') return undefined
        if (k === 'then') {
          if (!caminho.length) return undefined   // o cliente em si não é "promessa"
          return (ok, erro) => Promise.resolve({ data: dadosDe(caminho), error: null, count: 0, status: 200 }).then(ok, erro)
        }
        if (caminho.length && k === 'data') return dadosDe(caminho)
        if (caminho.length && k === 'error') return null
        if (caminho.length && k === 'count') return 0
        if (k === 'toJSON') return () => ({})
        return no(caminho.concat(k))
      },
      apply(_, __, args) {
        const ult = caminho[caminho.length - 1]
        const base = caminho.slice(0, -1)
        if (window.__AO_PEDIR && !base.length && (ult === 'from' || ult === 'rpc')) window.__AO_PEDIR(args[0])
        if (ult === 'from' && !base.length) return no(['from:' + args[0]])
        if (ult === 'rpc' && !base.length) return no(['rpc:' + args[0]])
        if (ult === 'subscribe' || ult === 'on') return no(base.concat(ult))
        return no(caminho)
      },
    })
  }

  const cliente = no([])
  window.supabase = { createClient: () => cliente }
})()
