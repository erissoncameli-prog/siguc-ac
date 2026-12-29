// Painel de Tarefas: abre a página real com os dados de tarefas.json (gerados pelas funções do banco; ver supabase/tests/tarefas/local/rodar.sh).
const fs = require('node:fs')
const path = require('node:path')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const DADOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'tarefas.json'), 'utf8'))
const ID = n => '00000000-0000-4000-9000-' + String(n).padStart(12, '0')   // os números de 90_exemplo.sql: 1 na minha vez · 3 para aprovar · 5 bloqueada · 9 concluída · 13 só uma parte é minha
const COM = n => '00000000-0000-4000-9400-' + String(n).padStart(12, '0')   // comunicados: 1 falta a minha ciência · 2 enviei, falta gente · 3 rascunho · 4 agendado · 5 já confirmei · 6 corrige o 5
const EU = '00000000-0000-0000-0000-000000000002'   // chefe do DEUC
const HOJE = '2026-12-28T10:00:00-05:00'

// Com as reuniões (14 marcada, eu organizo · 15 falta eu responder · 16 acontecendo agora · 17 falta escrever o que foi decidido · 18 realizada · 19 e 20 nasceram da 18)
const COM_REUNIOES = { ...DADOS, lista: DADOS.agenda.lista, detalhes: { ...DADOS.detalhes, ...DADOS.agenda.detalhes } }

// window.__RPC guarda o que a tela pediu; respostas troca o que uma função devolve; __SUBIU guarda os arquivos enviados
async function mesa(page, { largura = 1366, altura = 860, tema = 'claro', busca = '', nivel = 'editar', eu = EU, respostas = {}, dados = DADOS, falhaArquivo = false } = {}) {
  await page.clock.setFixedTime(new Date(HOJE))
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript(eu => { window.__USUARIO_TESTE = { id: eu, nome_completo: 'Pessoa de Teste', email: 'teste@exemplo.invalid', perfil: 'gestor', ativo: true } }, eu)
  await page.addInitScript({ path: path.join(__dirname, 'supabase-falso.js') })
  await page.addInitScript(([tema, dados, nivel, respostas, falhaArquivo]) => {
    localStorage.setItem('siguc_tema', tema)
    localStorage.setItem('siguc_ajuda_convite', '1')
    window.__RPC = []; window.__SUBIU = []
    const base = window.supabase.createClient, fila = {}
    window.supabase.createClient = (...a) => new Proxy(base(...a), { get(o, k) {
      if (k === 'rpc') return (fn, args = {}) => {
        if (!/^(tarefa|presenca|comunicado)/.test(fn)) return o.rpc(fn, args)
        window.__RPC.push([fn, args])
        const r = { tarefas_lista: dados.lista, tarefa_detalhe: dados.detalhes[args.p_tarefa] || null, tarefa_apoio: dados.apoio, tarefa_assuntos: (dados.assuntos[args.p_tipo] || []).filter(x => !args.p_id || x.id === args.p_id),
          tarefa_criar: '00000000-0000-4000-9000-000000000004', tarefa_comentar: 'comentario-novo', tarefa_situacao: 'comentario-novo',
          comunicados_lista: { ...dados.comunicados, detalhes: undefined }, comunicado_abrir: Object.values(dados.comunicados.detalhes).find(x => x.id === args.p_comunicado) || null, comunicado_salvar: '00000000-0000-4000-9400-000000000003',
          presenca_contagem: 6, presenca_exportar: { ...dados.detalhes[args.p_tarefa], exportado_por: 'Pessoa de Teste', exportado_em: '2026-12-28T15:00:00Z' }, ...respostas }
        let v = fn in r ? r[fn] : null
        if (v && v.fila) v = v.fila[Math.min(fila[fn] = (fila[fn] ?? -1) + 1, v.fila.length - 1)]   // uma resposta por vez
        return Promise.resolve(v && v.erro ? { data: null, error: { message: v.erro } } : { data: v, error: null })
      }
      if (k === 'from') return t => {
        const linhas = { minhas_permissoes: [{ chave: 'tarefas', nivel }], unidades_conservacao: dados.ucs }[t]
        if (!linhas) return o.from(t)
        const p = new Proxy(function () {}, { get: (_, m) => m === 'then' ? (f, g) => Promise.resolve({ data: linhas, error: null }).then(f, g) : () => p })
        return p
      }
      if (k === 'storage') return { from: bucket => ({
        upload: async (caminho, corpo, op) => { if (falhaArquivo) return { error: { message: 'sem rede' } }; window.__SUBIU.push([bucket, caminho, corpo.size, op.contentType]); return { error: null } },
        createSignedUrl: async caminho => ({ data: { signedUrl: `${location.origin}/assinado/${caminho}` }, error: null }) }) }
      return o[k]
    } })
  }, [tema, dados, nivel, respostas, falhaArquivo])
  await page.goto(`${BASE}/pages/tarefas.html${busca}`)
}

// página do QR da reunião: o banco é simulado na rede. assinar(corpo) → { status, corpo } ou 'sem rede'
async function assinar(page, { largura = 390, altura = 800, tema = 'claro', lista = DADOS.agenda.publica.aberta, enviar = () => ({ corpo: null, status: 204 }), token = 'exemplo16' } = {}) {
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(t => localStorage.setItem('siguc_tema', t), tema)
  const pedidos = []
  await page.route('**/*', async r => {
    const u = new URL(r.request().url()), json = (corpo, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: corpo === null ? '' : JSON.stringify(corpo) })
    if (r.request().method() === 'OPTIONS') return json({})
    if (u.pathname === '/api/env') return json({ supabaseUrl: 'http://banco.falso', supabaseKey: 'chave' })
    if (u.host === 'banco.falso') {
      if (u.pathname.includes('config_sistema')) return json([{ dados: {} }])
      const corpo = JSON.parse(r.request().postData() || '{}')
      pedidos.push([u.pathname.split('/').pop(), corpo])
      if (u.pathname.endsWith('presenca_publica')) return lista === 'sem rede' ? r.abort() : json(lista)
      const x = await enviar(corpo)
      return x === 'sem rede' ? r.abort() : json(x.corpo, x.status || 200)
    }
    return u.origin === new URL(BASE).origin ? r.continue() : r.abort()
  })
  await page.goto(`${BASE}/pages/presenca.html?l=${token}`)
  return pedidos
}
module.exports = { BASE, DADOS, COM_REUNIOES, ID, COM, EU, mesa, assinar }
