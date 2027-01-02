// Todos os projetos: abre a página real com os dados de projetos.json (gerados pelas funções do banco; supabase/tests/projetos/local/rodar.sh --exemplo).
const fs = require('node:fs')
const path = require('node:path')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const DADOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'projetos.json'), 'utf8'))
const AGORA = '2027-01-02T10:00:00-05:00'

// quem: gere | cuida (responde pelo REM) | setor (lê o REM) | resumo (só a lista). window.__RPC guarda o que a tela pediu; respostas troca o que uma função devolve; __SUBIU guarda os arquivos enviados
async function projetos(page, { quem = 'gere', largura = 1366, altura = 860, tema = 'claro', busca = '', respostas = {}, falhaArquivo = false, mudar = null } = {}) {
  const v = JSON.parse(JSON.stringify(DADOS[quem]))
  if (mudar) mudar(v)
  await page.clock.setFixedTime(new Date(AGORA))
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript(eu => { window.__USUARIO_TESTE = { id: eu, nome_completo: 'Pessoa de Teste', email: 'teste@exemplo.invalid', perfil: 'tecnico', ativo: true } }, v.dados.eu.id)
  await page.addInitScript({ path: path.join(__dirname, 'supabase-falso.js') })
  await page.addInitScript(([tema, v, respostas, falhaArquivo]) => {
    localStorage.setItem('siguc_tema', tema)
    localStorage.setItem('siguc_ajuda_convite', '1')
    window.__RPC = []; window.__SUBIU = []
    const base = window.supabase.createClient
    window.supabase.createClient = (...a) => new Proxy(base(...a), { get(o, k) {
      if (k === 'rpc') return (fn, args = {}) => {
        if (!/^prj_/.test(fn)) return o.rpc(fn, args)
        window.__RPC.push([fn, args])
        const r = { prj_dados: v.dados, prj_detalhe: v.fichas[args.p_codigo] || null, prj_contas: v.contas, prj_salvar: args.p_codigo || 'rem', prj_itens_colar: (args.p_linhas || []).filter(x => x.trim()).length, prj_metas_copiar: 4, prj_prazo_concluir: null, ...respostas }
        const x = fn in r ? r[fn] : null
        return Promise.resolve(x && x.erro ? { data: null, error: { message: x.erro } } : { data: x, error: null })
      }
      if (k === 'storage') return { from: bucket => ({
        upload: async (caminho, corpo, op) => { if (falhaArquivo) return { error: { message: 'sem rede' } }; window.__SUBIU.push([bucket, caminho, corpo.size, op.contentType]); return { error: null } },
        createSignedUrl: async caminho => ({ data: { signedUrl: `${location.origin}/assinado/${caminho}` }, error: null }) }) }
      return o[k]
    } })
  }, [tema, v, respostas, falhaArquivo])
  await page.goto(`${BASE}/pages/projetos.html${busca}`)
}
module.exports = { BASE, DADOS, projetos }
