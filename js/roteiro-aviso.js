// Primeiros cadastros fora da tela dele: o item do menu, a faixa no alto do módulo que ainda não dá para usar e o resumo da Visão Geral.
// Carregado por js/layout.js em toda tela de mesa. Guarda o último resumo no aparelho para não perguntar ao banco a cada página; quem não tem nada
// a fazer é conferido de novo só depois de uma hora. Sem resposta do banco, nada aparece e a tela segue igual. Nunca bloqueia nada.
;(function () {
  if (window.SigucRoteiro) return
  const CHAVE = 'siguc_roteiro', NADA_MS = 36e5, FRESCO_MS = 6e4
  const TELA = (location.pathname.split('/').pop() || '').replace(/\.html$/, '')
  // Os passos que travam cada módulo e as telas em que isso é dito
  const TRAVA = { frota: ['chefia-transporte', 'fonte', 'contrato', 'veiculo', 'motorista'], patrimonio: ['gestor-patrimonio', 'compras'], ti: ['chefia-ti'], contratos: ['cuida-contratos', 'contratos-vigentes'],
    brigadas: ['temporada', 'contratos-brigada', 'chefe-brigada'], biomonitor: ['contratos-monitor', 'acesso-monitor'], bacias: ['cotas'], socio: ['questionario', 'campanha-socio', 'aplicadores'] }
  const NOME = { frota: 'Frota', patrimonio: 'Patrimônio', ti: 'Chamados de TI', contratos: 'Contratos', brigadas: 'Brigadas', biomonitor: 'Biomonitor', bacias: 'Plataformas de Coleta', socio: 'Diagnóstico Socioeconômico' }
  const MODULO = { 'frota-administrar': 'frota', 'frota-viagens': 'frota', 'frota-dashboard': 'frota', patrimonio: 'patrimonio', chamados: 'ti', contratos: 'contratos',
    'admin-brigadas': 'brigadas', 'admin-biomonitor': 'biomonitor', 'rh-estacoes': 'bacias', 'socio-questionarios': 'socio' }[TELA]

  const eu = () => typeof appState !== 'undefined' && appState.usuario ? appState.usuario : null
  function ler() {
    try { const c = JSON.parse(localStorage.getItem(CHAVE) || 'null'); return c && eu() && c.uid === eu().id ? c : null } catch (e) { return null }
  }
  // dados = o que roteiro_passos devolveu
  function guardar(dados) {
    const p = dados.passos.filter(x => !x.oculto && x.como !== 'pausado'), meus = p.filter(x => x.meu), pend = meus.filter(x => !x.feito && !x.adiado), prox = p.find(x => x.lembrar && x.trava) || p.find(x => x.lembrar)
    const r = { uid: eu().id, em: Date.now(), n: prox ? pend.length : 0, abertos: meus.filter(x => !x.feito).length, feitos: meus.filter(x => x.feito).length, total: meus.length,
      proximo: prox ? { passo: prox.passo, falta: prox.falta } : null, trava: Object.fromEntries(Object.entries(TRAVA).map(([m, l]) => [m, pend.filter(x => l.includes(x.passo)).length])) }
    try { localStorage.setItem(CHAVE, JSON.stringify(r)) } catch (e) { /* sem armazenamento: pergunta de novo na próxima página */ }
    mostrar(r)
    return r
  }
  function mostrar(r) {
    api.atual = r
    const item = document.querySelector('#sidebar .nav-item[href$="/primeiros-cadastros.html"]')
    if (item) {
      item.hidden = !r.abertos && TELA !== 'primeiros-cadastros'
      const n = item.querySelector('.nav-n')
      if (n) { n.hidden = !r.n; n.textContent = r.n || '' }
    }
    faixa(r)
    document.dispatchEvent(new CustomEvent('roteiro', { detail: r }))
  }
  // No alto da tela: "veio do roteiro" (com a volta) ou "faltam cadastros para usar este módulo"
  function faixa(r) {
    const corpo = document.querySelector('.page-body'), velha = document.getElementById('rot-faixa'), n = MODULO ? r.trava[MODULO] : 0
    let fechou = false
    try { fechou = sessionStorage.getItem('siguc_roteiro_fechou') === MODULO } catch (e) { /* mostra */ }
    const texto = window._SIGUC_ROTEIRO ? 'Você veio de Primeiros cadastros. Quando terminar aqui, volte para o próximo passo.'
      : n && !fechou ? `${NOME[MODULO]}: ${n === 1 ? 'falta 1 cadastro' : `faltam ${n} cadastros`} para usar tudo. O que já funciona continua aberto.` : ''
    if (velha) velha.remove()
    if (!corpo || !texto || TELA === 'primeiros-cadastros') return
    const f = document.createElement('div')
    f.id = 'rot-faixa'; f.className = 'rot-faixa'; f.setAttribute('role', 'note')
    f.innerHTML = `<span>${texto}</span><a class="btn btn-sm btn-primary" href="primeiros-cadastros.html">${window._SIGUC_ROTEIRO ? 'Voltar ao roteiro' : 'Continuar'}</a>${window._SIGUC_ROTEIRO ? '' : '<button type="button" class="btn btn-sm btn-secondary">Agora não</button>'}`
    const b = f.querySelector('button')
    if (b) b.addEventListener('click', () => { try { sessionStorage.setItem('siguc_roteiro_fechou', MODULO) } catch (e) { /* some só desta vez */ } f.remove(); dispatchEvent(new Event('resize')) })
    corpo.prepend(f)
    dispatchEvent(new Event('resize'))   // a tela em colunas e o quadro da Frota medem a altura que sobra
  }
  async function buscar() {
    try {
      const { data, error } = await db.rpc('roteiro_passos')
      if (!error && data && data.passos) return guardar(data)
    } catch (e) { /* sem rede: fica como estava */ }
    return null
  }
  function iniciar() {
    const u = eu()
    if (!u || ['brigadista', 'pesquisador_externo'].includes(u.perfil)) return
    const c = ler(), idade = c ? Date.now() - c.em : Infinity
    if (c) mostrar(c); else if (window._SIGUC_ROTEIRO) faixa({ trava: {} })
    if (TELA === 'primeiros-cadastros') { if (window._SIGUC_ROTEIRO_DADOS) guardar(window._SIGUC_ROTEIRO_DADOS); return }   // a própria tela lê e avisa por guardar()
    if (TELA === 'dashboard' || idade > (c && c.abertos ? FRESCO_MS : NADA_MS)) buscar()
  }
  // O menu é desenhado dentro do início de cada tela, depois da sessão
  function esperar() {
    if (document.getElementById('sidebar') && eu()) { iniciar(); return }
    const mo = new MutationObserver(() => { if (document.getElementById('sidebar') && eu()) { mo.disconnect(); iniciar() } })
    mo.observe(document.documentElement, { childList: true, subtree: true })
  }
  const api = window.SigucRoteiro = { atual: null, guardar }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', esperar); else esperar()
})()
