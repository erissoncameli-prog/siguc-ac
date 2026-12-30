// Chamados de TI: abre a página real com os dados de chamados.json (gerados pelas funções do banco; ver supabase/tests/chamados/local/rodar.sh).
const fs = require('node:fs')
const path = require('node:path')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const DADOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'chamados.json'), 'utf8'))
// 1 recebido, do Tiago · 2 meu, em atendimento (anotação interna) · 3 parado: pergunta ao Tiago (foto e PDF) · 4 com colega · 5 resolvido, falta o Tiago confirmar · 6 esperando a chefia · 7 encerrado com nota · 8 recebido, plaqueta sem cadastro · 9 cancelado · 10 esperando peça
const ID = n => '00000000-0000-4000-9000-' + String(n).padStart(12, '0')
// 1 computador do Tiago (chamados 1 e 7) · 2 impressora · 3 sem plaqueta · 4 sem lugar · 5 em conserto · 6 fora de uso · 7 do Patrimônio
const EQ = n => '00000000-0000-4000-9100-' + String(n).padStart(12, '0')
const P = n => '00000000-0000-0000-0000-0000000000' + String(n).padStart(2, '0')
const QUEM = { ti: P(15), pessoa: P(3), chefe: P(2), chefe_ti: P(16) }
const AGORA = '2026-12-28T10:00:00-05:00'

// vida: os casos da etapa 4 (12 na garantia, 13 no conserto e atrasado, 14 equipamento novo, 15 apagar os dados); o texto escolhe em que passo está a entrega do 14:
// escolher | gestor | termo | recusado | entregue
// quem: ti | pessoa | chefe | chefe_ti. window.__RPC guarda o que a tela pediu; respostas troca o que uma função devolve; __SUBIU guarda os arquivos enviados
async function chamados(page, { quem = 'ti', largura = 1366, altura = 860, tema = 'claro', busca = '', respostas = {}, dados = {}, falhaArquivo = false, vida = null } = {}) {
  const v = { ...DADOS.ti, ...DADOS[quem], ...dados }, V = DADOS.vida
  if (vida) Object.assign(v, { lista: V.lista, detalhes: { ...V.detalhes, ...(V.entrega[vida] ? { [ID(14)]: V.entrega[vida] } : {}) } })
  await page.clock.setFixedTime(new Date(AGORA))
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript(eu => { window.__USUARIO_TESTE = { id: eu, nome_completo: 'Pessoa de Teste', email: 'teste@exemplo.invalid', perfil: 'tecnico', ativo: true } }, QUEM[quem])
  await page.addInitScript({ path: path.join(__dirname, 'supabase-falso.js') })
  await page.addInitScript(([tema, v, eq, eqDet, respostas, falhaArquivo, painel]) => {
    localStorage.setItem('siguc_tema', tema)
    localStorage.setItem('siguc_ajuda_convite', '1')
    window.__RPC = []; window.__SUBIU = []
    const base = window.supabase.createClient, fila = {}
    window.supabase.createClient = (...a) => new Proxy(base(...a), { get(o, k) {
      if (k === 'rpc') return (fn, args = {}) => {
        if (!/^chamado/.test(fn)) return o.rpc(fn, args)
        window.__RPC.push([fn, args])
        const achado = eq.equipamentos.find(e => e.tombamento && e.tombamento.replace(/^0+/, '') === String(args.p_numero || '').replace(/^0+/, ''))
        const r = { chamados_lista: v.lista, chamado_detalhe: v.detalhes[args.p_chamado] || null, chamado_apoio: v.apoio, chamado_equipamentos: eq, chamado_equipamento: eqDet[args.p_id] || null, chamado_equipamento_achar: achado || null, chamados_painel: args.p_de ? painel.desde_2025 : painel.tudo,
          chamado_abrir: args.p && args.p.id, chamado_acao: 'mensagem-nova', chamado_comentar: 'mensagem-nova', chamado_equipamento_salvar: '00000000-0000-4000-9100-000000000001', ...respostas }
        let x = fn in r ? r[fn] : null
        if (x && x.fila) x = x.fila[Math.min(fila[fn] = (fila[fn] ?? -1) + 1, x.fila.length - 1)]   // uma resposta por vez
        return Promise.resolve(x && x.erro ? { data: null, error: { message: x.erro } } : { data: x, error: null })
      }
      if (k === 'from') return t => {
        if (t !== 'minhas_permissoes') return o.from(t)
        const p = new Proxy(function () {}, { get: (_, m) => m === 'then' ? (f, g) => Promise.resolve({ data: [{ chave: 'chamados', nivel: 'visualizar' }], error: null }).then(f, g) : () => p })
        return p
      }
      if (k === 'storage') return { from: bucket => ({
        upload: async (caminho, corpo, op) => { if (falhaArquivo) return { error: { message: 'sem rede' } }; window.__SUBIU.push([bucket, caminho, corpo.size, op.contentType]); return { error: null } },
        getPublicUrl: caminho => ({ data: { publicUrl: `https://banco.invalid/storage/v1/object/public/${bucket}/${caminho}` } }),
        createSignedUrls: async l => ({ data: l.map(path => ({ path, signedUrl: `${location.origin}/pwa/icons/icon-192.png` })), error: null }),
        createSignedUrl: async caminho => ({ data: { signedUrl: `${location.origin}/assinado/${caminho}` }, error: null }) }) }
      return o[k]
    } })
  }, [tema, v, vida ? V.equipamentos : DADOS.equipamentos, vida ? V.equip_detalhes : DADOS.equip_detalhes, respostas, falhaArquivo, DADOS.painel])
  await page.goto(`${BASE}/pages/chamados.html${busca}`)
}
module.exports = { BASE, DADOS, ID, EQ, P, QUEM, chamados }
