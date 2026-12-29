// Painel de reuniões: abre a aba Reuniões de Tarefas e Reuniões com os dados de reunioes.json (gerados pelas funções do banco; ver supabase/tests/tarefas/local/rodar.sh --painel).
const fs = require('node:fs')
const path = require('node:path')
const T = require('./tarefas.js')   // as tarefas da mesma página
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const DADOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'reunioes.json'), 'utf8'))
const HOJE = '2026-12-28T10:00:00-05:00'
const setor = sigla => DADOS.diretora.setores.find(s => s.sigla === sigla).id
// O público que o banco de mentira devolve para cada filtro
const publico = a => a.p_projeto === 'Fundo Amazônia' ? DADOS.publico['Fundo Amazônia'] : a.p_setor === setor('DEUC') ? DADOS.publico.DEUC : DADOS.publico.tudo

// quem: diretora (vê três setores e o público) | tecnica (só o DEBIO, sem o público) | sem_nada. window.__RPC guarda o que a tela pediu.
async function mesa(page, { quem = 'diretora', dados = {}, tarefas = T.COM_REUNIOES, largura = 1366, altura = 900, tema = 'claro', busca = '', nivel = 'editar', respostas = {} } = {}) {
  await page.clock.setFixedTime(new Date(HOJE))
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript(() => { window.__USUARIO_TESTE = { id: 'u1', nome_completo: 'Pessoa de Teste', email: 'teste@exemplo.invalid', perfil: 'gestor', ativo: true } })
  await page.addInitScript({ path: path.join(__dirname, 'supabase-falso.js') })
  await page.exposeFunction('__publico', publico)
  await page.addInitScript(([tema, painel, nivel, respostas, tarefas]) => {
    localStorage.setItem('siguc_tema', tema)
    localStorage.setItem('siguc_ajuda_convite', '1')
    window.__RPC = []
    const base = window.supabase.createClient
    window.supabase.createClient = (...a) => new Proxy(base(...a), { get(o, k) {
      if (k === 'rpc') return async (fn, args = {}) => {
        const outras = { tarefas_lista: tarefas.lista, tarefa_apoio: tarefas.apoio, tarefa_detalhe: tarefas.detalhes[args.p_tarefa] || null, comunicados_lista: { ...tarefas.comunicados, detalhes: undefined } }
        if (fn in outras) return { data: outras[fn], error: null }
        if (!/^reuni/.test(fn)) return o.rpc(fn, args)
        window.__RPC.push([fn, args])
        const v = fn in respostas ? respostas[fn] : fn === 'reunioes_painel' ? painel : await window.__publico(args)
        return v && v.erro ? { data: null, error: { message: v.erro } } : { data: v, error: null }
      }
      if (k === 'from') return t => {
        if (t !== 'minhas_permissoes') return o.from(t)
        const p = new Proxy(function () {}, { get: (_, m) => m === 'then' ? (f, g) => Promise.resolve({ data: [{ chave: 'tarefas', nivel }], error: null }).then(f, g) : () => p })
        return p
      }
      return o[k]
    } })
  }, [tema, { ...DADOS[quem], ...dados }, nivel, respostas, tarefas])
  await page.goto(`${BASE}/pages/tarefas.html?ver=reunioes${busca.replace('?', '&')}`)
}
module.exports = { BASE, DADOS, setor, publico, mesa }
