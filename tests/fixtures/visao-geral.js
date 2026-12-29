// Visão Geral: abre a página real com um banco falso que aplica os filtros que a tela manda, recusa coluna que não existe e devolve no máximo 1.000 linhas,
// como o de verdade (foi por pedir coluna inexistente que a tela antiga mostrou 0 alertas por meses). Nomes de UC são públicos; o resto é inventado.
const path = require('node:path')
const T = require('./tarefas.js')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const HOJE = '2026-12-28T10:00:00-05:00'
const dia = n => new Date(Date.parse(HOJE) - n * 864e5).toISOString().slice(0, 10)
const COLUNAS = {
  unidades_conservacao: 'id codigo nome categoria grupo esfera area_ha status ativo', ocorrencias: 'id titulo tipo severidade status uc_id criado_em',
  alertas_ambientais: 'id fonte tipo severidade uc_id area_ha data_referencia data_deteccao ativo', pesquisas: 'id numero etapa uc_id inadimplente aap_numero', projetos_analise: 'id titulo status uc_id',
  notificacoes: 'id tipo status sla_prazo meta remetente_id',
}
const uc = (id, nome, categoria, esfera, area_ha, x = {}) => ({ id, nome, categoria, esfera, area_ha, grupo: ['PI', 'ESEC'].includes(categoria) ? 'protecao_integral' : 'uso_sustentavel', status: 'criada', ativo: true, ...x })
const UCS = [uc('lago', 'APA Lago do Amapá', 'APA', 'estadual', 5213), uc('afluente', 'Floresta Estadual do Afluente', 'FLOE', 'estadual', 155120), uc('antimary', 'Floresta Estadual do Antimary', 'FLOE', 'estadual', 47065), uc('chandless', 'Parque Estadual Chandless', 'PI', 'estadual', 693366),
  ...['São Francisco', 'Japiim', 'Mogno', 'Gregório', 'Liberdade', 'Exemplo'].map((n, i) => uc('e' + i, 'Unidade ' + n, i % 2 ? 'ARIE' : 'FLOE', 'estadual', 1000 * (i + 1))),
  uc('chico', 'RESEX Chico Mendes', 'RESEX', 'federal', 926912), uc('macaua', 'FLONA Macauã', 'FLONA', 'federal', 177047), uc('irineu', 'APA Irineu Serra', 'APA', 'municipal', 843), uc('velha', 'Unidade desativada', 'APA', 'estadual', 9, { ativo: false })]
let n = 0
const alertas = (uc_id, tipo, quantos, dias) => Array.from({ length: quantos }, () => ({ id: 'a' + String(n++).padStart(5, '0'), tipo, severidade: 'media', uc_id, data_referencia: dia(dias), ativo: true }))
const TABELAS = {
  unidades_conservacao: UCS,
  // 40 dias atrás e inativo não contam; fora de UC só conta no "Acre todo"
  alertas_ambientais: [...alertas('lago', 'queimada', 3, 2), ...alertas('lago', 'queimada', 2, 20), ...alertas('afluente', 'queimada', 1, 9), ...alertas('afluente', 'desmatamento', 1, 12), ...alertas('chico', 'queimada', 12, 5), ...alertas(null, 'queimada', 182, 6), ...alertas('lago', 'queimada', 7, 40), ...alertas('lago', 'queimada', 1, 1).map(a => ({ ...a, ativo: false }))],
  ocorrencias: [], pesquisas: ['lago', 'antimary', 'chandless'].map((u, i) => ({ id: 'p' + i, etapa: 'arquivada', uc_id: u, inadimplente: false })), projetos_analise: [{ id: 'j1', status: 'em_analise', uc_id: null }, { id: 'j2', status: 'rascunho', uc_id: 'lago' }],
  // de outros departamentos, já resolvido ou ainda no prazo: nenhum conta
  notificacoes: [...Array.from({ length: 40 }, (_, i) => ({ id: 'n' + i, tipo: 'alerta_quelonios', status: 'enviada', sla_prazo: '2026-01-01T00:00:00Z' })), { id: 'n90', tipo: 'car', status: 'resolvida', sla_prazo: '2026-01-01T00:00:00Z' }, { id: 'n91', tipo: 'car', status: 'enviada', sla_prazo: '2999-01-01T00:00:00Z' }],
}

// falha: ['tabela' ou 'tarefas_lista'] · perms: { modulo: nivel } · tarefas: o que tarefas_lista devolve
async function mesa(page, { tabelas = {}, falha = [], perms = {}, tarefas = [], largura = 1366, altura = 900, tema = 'claro', busca = '', perfil = 'gestor' } = {}) {
  await page.clock.setFixedTime(new Date(HOJE))
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript(([id, perfil]) => { window.__USUARIO_TESTE = { id, nome_completo: 'Pessoa de Teste', email: 'teste@exemplo.invalid', perfil, ativo: true } }, [T.EU, perfil])
  await page.addInitScript({ path: path.join(__dirname, 'supabase-falso.js') })
  await page.addInitScript({ path: path.join(__dirname, 'filtro-or.js') })
  await page.addInitScript(([tema, tabelas, colunas, falha, perms, tarefas]) => {
    localStorage.setItem('siguc_tema', tema)
    localStorage.setItem('siguc_ajuda_convite', '1')
    window.__FALHA = falha; window.__PEDIU = []
    const base = window.supabase.createClient, erro = m => ({ data: null, count: null, error: { message: m } })
    const consulta = tabela => {
      const filtros = [], cmp = { eq: (a, b) => a === b, neq: (a, b) => a !== b, gte: (a, b) => a >= b, lt: (a, b) => a < b }
      let cols = [], opcoes = {}, faixa = [0, 999]
      const q = new Proxy({}, { get: (_, m) => {
        if (m === 'select') return (s, o = {}) => { cols = s.split(','); opcoes = o; return q }
        if (m in cmp) return (c, v) => { cols.push(c); filtros.push(x => cmp[m](x[c], v)); return q }
        if (m === 'not') return (c, op, v) => { if (op !== 'in') throw new Error('not ' + op); const l = v.replace(/[()]/g, '').split(','); cols.push(c); filtros.push(x => !l.includes(x[c])); return q }
        if (m === 'or') return f => { filtros.push(window.filtroOr(f)); return q }
        if (m === 'order') return c => { cols.push(c); return q }
        if (m === 'range') return (a, b) => { faixa = [a, Math.min(b, a + 999)]; return q }
        if (m === 'then') return (ok, ko) => {
          window.__PEDIU.push(tabela)
          const ruim = cols.find(c => !colunas[tabela].split(' ').includes(c.trim())), l = tabelas[tabela].filter(x => filtros.every(f => f(x)))
          return Promise.resolve(window.__FALHA.includes(tabela) ? erro('Falhou a rede') : ruim ? erro(`column ${ruim} does not exist`) : { data: opcoes.head ? null : l.slice(faixa[0], faixa[1] + 1), count: opcoes.count ? l.length : null, error: null }).then(ok, ko)
        }
        throw new Error('a simulação não conhece .' + String(m))
      } })
      return q
    }
    window.supabase.createClient = (...a) => new Proxy(base(...a), { get(o, k) {
      if (k === 'rpc') return (fn, args) => { window.__PEDIU.push(fn); return fn !== 'tarefas_lista' ? o.rpc(fn, args) : Promise.resolve(window.__FALHA.includes(fn) ? erro('Falhou a rede') : { data: tarefas, error: null }) }
      if (k === 'from') return t => {
        if (t === 'minhas_permissoes') { const l = Object.entries(perms).map(([chave, nivel]) => ({ chave, nivel })), p = new Proxy(function () {}, { get: (_, m) => m === 'then' ? (f, g) => Promise.resolve({ data: l, error: null }).then(f, g) : () => p }); return p }
        // o sino lê notificacoes por função; aqui só chega a contagem da Visão Geral
        return colunas[t] ? consulta(t) : o.from(t)
      }
      return o[k]
    } })
  }, [tema, { ...TABELAS, ...tabelas }, COLUNAS, falha, perms, tarefas])
  await page.goto(`${BASE}/pages/dashboard.html${busca}`)
}
module.exports = { BASE, HOJE, TABELAS, UCS, dia, alertas, mesa }
