// Pulso da Equipe: abre as páginas reais com os dados de pulso.json (gerados pelas funções do banco; ver supabase/tests/pulso/local/rodar.sh).
const fs = require('node:fs')
const path = require('node:path')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const DADOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'pulso.json'), 'utf8'))
const ID = n => '00000000-0000-4000-9000-' + String(n).padStart(12, '0')   // 1 setembro · 2 outubro · 3 sem resultado · 4 dezembro (com tudo) · 5 aberto com respostas · 6 aberto vazio
const EU = '00000000-0000-0000-0000-000000000001'

// mesa: window.__RPC guarda o que a tela pediu; respostas troca o que uma função devolve
async function mesa(page, { largura = 1366, altura = 860, tema = 'claro', busca = '', nivel = 'editar', respostas = {}, dados = DADOS } = {}) {
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript(eu => { window.__USUARIO_TESTE = { id: eu, nome_completo: 'Pessoa de Teste', email: 'teste@exemplo.invalid', perfil: 'gestor', ativo: true } }, EU)
  await page.addInitScript({ path: path.join(__dirname, 'supabase-falso.js') })
  await page.addInitScript(([tema, dados, nivel, respostas]) => {
    localStorage.setItem('siguc_tema', tema)
    localStorage.setItem('siguc_ajuda_convite', '1')
    window.__RPC = []
    const base = window.supabase.createClient
    window.supabase.createClient = (...a) => new Proxy(base(...a), { get(o, k) {
      if (k === 'rpc') return (fn, args) => {
        if (!fn.startsWith('pulso_')) return o.rpc(fn, args)
        window.__RPC.push([fn, args])
        const r = { pulso_lista: dados.lista, pulso_detalhe: dados.detalhes[(args || {}).p_ciclo] || null, pulso_editores_ver: dados.editores, pulso_perguntas_padrao: dados.padrao, pulso_contagem: 13, pulso_criar: '00000000-0000-4000-9000-000000000006',
          pulso_exportar: { ...dados.detalhes[(args || {}).p_ciclo], exportado_por: 'Pessoa de Teste', exportado_em: '2026-12-28T12:00:00Z' }, pulso_exportar_lista: dados.lista, ...respostas }
        const v = fn in r ? r[fn] : null
        return Promise.resolve(v && v.erro ? { data: null, error: { message: v.erro } } : { data: v, error: null })
      }
      if (k === 'from') return t => {
        if (t !== 'minhas_permissoes') return o.from(t)
        const p = new Proxy(function () {}, { get: (_, m) => m === 'then' ? (f, g) => Promise.resolve({ data: [{ chave: 'pulso', nivel }], error: null }).then(f, g) : () => p })
        return p
      }
      return o[k]
    } })
  }, [tema, dados, nivel, respostas])
  await page.goto(`${BASE}/pages/pulso.html${busca}`)
}

// página do QR: o banco é simulado na rede. enviar(corpo) → { status, corpo }
async function responder(page, { largura = 390, altura = 800, tema = 'claro', ciclo = DADOS.publico, enviar = () => ({ corpo: { ok: true } }), token = 'exemplo5' } = {}) {
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(t => localStorage.setItem('siguc_tema', t), tema)
  const pedidos = []
  await page.route('**/*', async r => {
    const u = new URL(r.request().url()), json = (corpo, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(corpo) })
    if (r.request().method() === 'OPTIONS') return json({})
    if (u.pathname === '/api/env') return json({ supabaseUrl: 'http://banco.falso', supabaseKey: 'chave' })
    if (u.host === 'banco.falso') {
      if (u.pathname.includes('config_sistema')) return json([{ dados: {} }])
      const corpo = JSON.parse(r.request().postData() || '{}')
      pedidos.push([u.pathname.split('/').pop(), corpo])
      if (u.pathname.endsWith('pulso_publico_ciclo')) return typeof ciclo === 'function' ? ciclo(r, json) : json(ciclo)
      const x = await enviar(corpo)
      return x === 'sem rede' ? r.abort() : json(x.corpo, x.status || 200)
    }
    return u.origin === new URL(BASE).origin ? r.continue() : r.abort()
  })
  await page.goto(`${BASE}/pages/pulso-responder.html?c=${token}`)
  return pedidos
}
module.exports = { BASE, DADOS, ID, EU, mesa, responder }
