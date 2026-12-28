// Painel de Tarefas: abre a página real com os dados de tarefas.json (gerados pelas funções do banco; ver supabase/tests/tarefas/local/rodar.sh).
const fs = require('node:fs')
const path = require('node:path')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const DADOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'tarefas.json'), 'utf8'))
const ID = n => '00000000-0000-4000-9000-' + String(n).padStart(12, '0')   // os números de 90_exemplo.sql: 1 na minha vez · 3 para aprovar · 5 bloqueada · 9 concluída · 13 só uma parte é minha
const EU = '00000000-0000-0000-0000-000000000002'   // chefe do DEUC
const HOJE = '2026-12-28T10:00:00-05:00'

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
        if (!/^tarefa/.test(fn)) return o.rpc(fn, args)
        window.__RPC.push([fn, args])
        const r = { tarefas_lista: dados.lista, tarefa_detalhe: dados.detalhes[args.p_tarefa] || null, tarefa_apoio: dados.apoio, tarefa_assuntos: (dados.assuntos[args.p_tipo] || []).filter(x => !args.p_id || x.id === args.p_id),
          tarefa_criar: '00000000-0000-4000-9000-000000000004', tarefa_comentar: 'comentario-novo', tarefa_situacao: 'comentario-novo', ...respostas }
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
module.exports = { BASE, DADOS, ID, EU, mesa }
