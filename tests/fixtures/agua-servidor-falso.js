// Servidor falso do app de campo da Água: o estado fica no Node e sobrevive a recarregar a página.
// Dados inventados. Imita o que importa para o uso sem sinal: chave única por uuid_cliente e por
// código da amostra, e o gatilho que gera o código. Quem manda é o teste:
//   srv.rede = false        srv.sessaoTrava = true (getSession nunca responde)
//   srv.perderResposta = n  grava, mas a resposta não chega (n vezes)
//   srv.recusar = { code, message }   recusa a próxima gravação de coleta
const UID = '00000000-0000-4000-8000-000000000001'
const PONTOS = [
  { id: 'p1', codigo_ana: '13600002', nome: 'Rio Teste, Ponte Nova', municipio: 'Rio Branco', rio: 'Rio Teste', geom: { type: 'Point', coordinates: [-67.8243, -9.9754] } },
  { id: 'p2', codigo_ana: '13400000', nome: 'Rio Teste, Porto', municipio: 'Xapuri', rio: 'Rio Teste', geom: { type: 'Point', coordinates: [-68.5, -10.65] } },
]

function criar() {
  const srv = {
    rede: true, sessaoTrava: false, perderResposta: 0, recusar: null, chamadas: [], coletas: [], arquivos: [], seq: 0,
    pontos: PONTOS, faixas: [], equipamentos: [], deOutros: [],   // deOutros: coletas da campanha feitas por outras pessoas
    usuario: { id: UID, nome_completo: 'Teste Coletor', perfil: 'tecnico', ativo: true, deve_trocar_senha: false, foto_url: null },
  }
  const falhaDeRede = { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } }

  srv.atender = q => {
    srv.chamadas.push(q)
    if (!srv.rede) return falhaDeRede
    if (q.tabela === 'usuarios') return { data: srv.usuario, error: null }
    if (q.tabela === 'agua_pontos_coleta') return { data: srv.pontos, error: null }
    if (q.tabela === 'vw_agua_baseline_ponto') return { data: srv.faixas, error: null }
    if (q.tabela === 'agua_equipamentos') return { data: srv.equipamentos, error: null }
    if (q.tabela === 'agua_coletas' && q.op === 'select') return { data: srv.deOutros, error: null }
    if (q.tabela === 'storage') {
      const jaEsta = srv.arquivos.includes(q.caminho)
      srv.arquivos.push(q.caminho)
      return { data: null, error: jaEsta && !q.opts?.upsert ? { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' } : null }
    }
    if (q.tabela !== 'agua_coletas') return { data: q.unico ? null : [], error: null }

    if (q.op !== 'enviar') return { data: [], error: null }
    // Espelho de agua_coleta_enviar (migration 410), conferida de verdade em supabase/tests/agua.
    if (srv.recusar) { const error = srv.recusar; srv.recusar = null; return { data: null, error } }
    const recusa = message => ({ data: null, error: { code: 'P0001', message } })
    const { corrigida, ...p } = q.dados
    let c = srv.coletas.find(x => x.uuid_cliente === p.uuid_cliente), situacao = 'ja_recebida'
    if (!c || corrigida) {
      const codigo = p.codigo_amostra || c?.codigo_amostra || `COL-2026-${String(++srv.seq).padStart(4, '0')}`
      if (srv.coletas.some(x => x !== c && x.codigo_amostra === codigo)) return recusa(`agua: O código ${codigo} já foi usado em outra coleta. Toque em Corrigir e confira o código do frasco.`)
      if (c && c.status !== 'aguardando_lab') return recusa('agua: Esta coleta já está no sistema e não pode mais ser corrigida pelo app. Peça a correção a quem cuida dos laudos e descarte esta cópia.')
      situacao = c ? 'corrigida' : 'gravada'
      if (!c) srv.coletas.push(c = { id: 'id' + srv.coletas.length, status: 'aguardando_lab' })
      Object.assign(c, p, { codigo_amostra: codigo })
    }
    if (srv.perderResposta > 0) { srv.perderResposta--; return falhaDeRede }
    return { data: { id: c.id, codigo: c.codigo_amostra, situacao }, error: null }
  }
  return srv
}

// Prepara a página: cliente falso no lugar da biblioteca e /api/env local.
async function instalar(page, srv, { sessao = true } = {}) {
  await page.route(/cdn\.jsdelivr\.net|fonts\.g|api\.github\.com|\/api\/env/, r => r.abort())
  await page.route('http://supabase.falso/**', r => srv.rede ? r.fulfill({ json: [], headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }) : r.abort('internetdisconnected'))
  await page.exposeFunction('__atender', q => srv.atender(q))
  await page.exposeFunction('__auth', op => op === 'travada' ? srv.sessaoTrava : srv.rede)
  await page.addInitScript(({ UID, sessao }) => {
    const CHAVE = 'siguc-agua-session'
    if (sessao && !sessionStorage.getItem('semeado')) {
      sessionStorage.setItem('semeado', '1')
      localStorage.setItem(CHAVE, JSON.stringify({ access_token: 't', expires_at: 4102444800, user: { id: UID } }))
    }
    window.loadEnv = () => Promise.resolve({ supabaseUrl: 'http://supabase.falso', supabaseKey: 'k' })
    const consulta = tabela => {
      const q = { tabela, op: 'select', filtros: [] }
      const p = {
        select() { return p }, order() { return p }, limit() { return p },
        eq(c, v) { q.filtros.push(['eq', c, v]); return p }, is(c, v) { q.filtros.push(['is', c, v]); return p }, in(c, v) { q.filtros.push(['in', c, v]); return p },
        single() { q.unico = true; return p }, maybeSingle() { q.unico = true; return p },
        then(ok, erro) { return window.__atender(q).then(ok, erro) },
      }
      return p
    }
    const auth = {
      async getSession() {
        if (await window.__auth('travada')) return new Promise(() => {})
        return { data: { session: JSON.parse(localStorage.getItem(CHAVE) || 'null') }, error: null }
      },
      async signOut(o) {   // como a biblioteca de verdade: sem servidor, a sessão continua no aparelho
        (window.__saidas ||= []).push(o?.scope || 'sem escopo')
        if (!await window.__auth('rede')) return { error: { message: 'Failed to fetch' } }
        localStorage.removeItem(CHAVE); return { error: null }
      },
      async signInWithPassword() {
        const session = { access_token: 't', expires_at: 4102444800, user: { id: UID } }
        localStorage.setItem(CHAVE, JSON.stringify(session)); return { data: { session }, error: null }
      },
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    }
    const storage = { from: b => ({
      upload: async (caminho, blob, opts) => { const r = await window.__atender({ tabela: 'storage', op: 'upload', caminho, opts }); return { error: r.error } },
      getPublicUrl: c => ({ data: { publicUrl: `https://x/${b}/${c}` } }),
      createSignedUrl: async () => ({ data: null, error: {} }),
    }) }
    const rpc = async (nome, a) => nome === 'agua_coleta_enviar' ? window.__atender({ tabela: 'agua_coletas', op: 'enviar', dados: a.p }) : { data: [], error: null }
    window.supabase = { createClient: () => ({ from: consulta, rpc, auth, storage }) }
  }, { UID, sessao })
}

module.exports = { criar, instalar, UID, PONTOS }
