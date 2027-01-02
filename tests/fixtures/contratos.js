// Contratos: abre a página real com os dados de contratos.json (gerados pelas funções do banco; supabase/tests/contratos/local/rodar.sh --exemplo).
const fs = require('node:fs')
const path = require('node:path')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const DADOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'contratos.json'), 'utf8'))
// a etapa 4: combustível, compra que vira bem, contrato pago por dois, e o que o relatório recebe (rodar.sh --exemplo-ligacoes)
const LIGACOES = JSON.parse(fs.readFileSync(path.join(__dirname, 'contratos-ligacoes.json'), 'utf8'))
const id = numero => DADOS.gere.dados.contratos.find(c => c.numero === numero).id
const AGORA = '2027-01-02T10:00:00-05:00'

// quem: super | gere | fiscal (de três contratos) | setor (lê o da água) | resumo (só a lista). window.__RPC guarda o que a tela pediu; respostas troca o que uma função devolve; __SUBIU guarda os arquivos enviados
async function contratos(page, { quem = 'gere', largura = 1366, altura = 860, tema = 'claro', busca = '', respostas = {}, falhaArquivo = false, mudar = null, ligacoes = false } = {}) {
  const v = JSON.parse(JSON.stringify((ligacoes ? LIGACOES : DADOS)[quem]))
  const exportar = { '': LIGACOES.exportar, rem: LIGACOES.exportar_rem }
  if (mudar) mudar(v)
  await page.clock.setFixedTime(new Date(AGORA))
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript(eu => { window.__USUARIO_TESTE = { id: eu, nome_completo: 'Pessoa de Teste', email: 'teste@exemplo.invalid', perfil: 'tecnico', ativo: true } }, v.dados.eu.id)
  await page.addInitScript({ path: path.join(__dirname, 'supabase-falso.js') })
  await page.addInitScript(([tema, v, respostas, falhaArquivo, exportar, portal]) => {
    localStorage.setItem('siguc_tema', tema)
    localStorage.setItem('siguc_ajuda_convite', '1')
    window.__RPC = []; window.__SUBIU = []
    const base = window.supabase.createClient
    window.supabase.createClient = (...a) => new Proxy(base(...a), { get(o, k) {
      if (k === 'rpc') return (fn, args = {}) => {
        if (!/^ct_/.test(fn)) return o.rpc(fn, args)
        window.__RPC.push([fn, args])
        const r = { ct_dados: v.dados, ct_detalhe: v.fichas[args.p_id] || null, ct_contas: v.contas, ct_salvar: args.p_id || (v.dados.contratos[0] || {}).id, ct_itens_varios: (args.p || []).length, ct_entregar: args.p_id, ct_portal_lista: portal, ct_portal_trazer: { contratos: 1, itens: 0 }, ct_importar: { contratos: (args.p || []).length, novos: 1, itens: 0 },
          ct_exportar: fn === 'ct_exportar' && (args.p.contrato ? { ...exportar[''], projeto: null, contratos: exportar[''].contratos.filter(c => c.id === args.p.contrato) } : exportar[args.p.projeto || '']), ...respostas }
        const x = fn in r ? r[fn] : null
        return Promise.resolve(x && x.erro ? { data: null, error: { message: x.erro } } : { data: x, error: null })
      }
      if (k === 'storage') return { from: bucket => ({
        upload: async (caminho, corpo, op) => { if (falhaArquivo) return { error: { message: 'sem rede' } }; window.__SUBIU.push([bucket, caminho, corpo.size, op.contentType]); return { error: null } },
        createSignedUrl: async caminho => ({ data: { signedUrl: `${location.origin}/assinado/${caminho}` }, error: null }) }) }
      return o[k]
    } })
  }, [tema, v, respostas, falhaArquivo, exportar, DADOS.portal])
  await page.goto(`${BASE}/pages/contratos.html${busca}`)
}
module.exports = { BASE, DADOS, LIGACOES, contratos, id }
