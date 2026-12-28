// Relatório do Biomonitor e Relatório Científico na página real, com Supabase falso. Números = produção em 28/12/2026; nomes inventados.
const path = require('node:path')
const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'

const FECH = {
  soltos_total: 6500, soltos_contados: 2189, soltos_estimados: 4311, ninhos: 568, ninhos_conferidos: 147,
  ninhos_encerrados: 409, ovos_encerrados: 8970, predados_total: 50, predados_contados: 12, predados_estimados: 38,
  ovos_predados_estimados: 765, ovos_gorados_estimados: 3894, data_soltura: '2026-12-17', predador: 'cachorro',
  metodo: 'Total aproximado informado pela equipe.', lancado_por: 'Servidor de Teste', lancado_em: '2026-12-25T21:09:06Z',
  praias: [
    { praia: 'Praia Berçário 01 JE', soltos_contados: 1793, soltos_estimados: 381, ninhos_encerrados: 74 },
    { praia: 'Praia Berçário 02 FA', soltos_contados: 396, soltos_estimados: 3930, ninhos_encerrados: 335 }],
}
const TAXAS = {
  ninhos: 568, motivo: null, a_conferir: 46,
  conferidos: { ninhos: 147, com_filhote: 145, perdidos: 12, desfecho: 159, encerrados: 409, sem_desfecho: 0, incubados: 3271, vivos: 2189, mortos: 143, nao_nascidos: 775, taxa_pct: 66.9, nidificacao_pct: 91.2 },
  temporada: { estimada: true, ovos_postos: 12451, taxa_pct: 52.2, filhotes: 6500, filhotes_contados: 2189, filhotes_estimados: 4311, goraram: 4669, goraram_contados: 775, goraram_estimados: 3894,
    perdidos: 1036, perdidos_contados: 271, perdidos_estimados: 765, mortos: 143, diferenca: 103, viaveis: 11415, com_filhote: 430, com_filhote_contados: 145, com_filhote_estimados: 285,
    com_filhote_min: 341, com_filhote_max: 516, nidificacao_pct: 75.7, nidificacao_min_pct: 60, nidificacao_max_pct: 90.8, media_filhotes_ninho: 15.1, predados: 50, predados_contados: 12, predacao_pct: 8.8 },
}
// Filtro por UC: 14 dos 36 ninhos só têm total por praia berçário
const TAXAS_UC = { ninhos: 36, motivo: 'recorte', temporada: null, a_conferir: 8,
  conferidos: { ninhos: 22, com_filhote: 21, perdidos: 0, desfecho: 22, encerrados: 14, sem_desfecho: 0, incubados: 453, vivos: 290, mortos: 33, nao_nascidos: 80, taxa_pct: 64, nidificacao_pct: 95.5 } }
const KPIS = { total_ninhos: 568, eclodidos: 147, perdidos: 12, encerrados: 409, transferidos: 0, pendentes: 0, soltados: 145,
  eclodidos_status: 2, em_bercario: 0, total_ovos_postura: 12451, media_ovos_postura: 21.9, total_ovos_viaveis: 12180, total_filhotes_vivos: 2189, total_filhotes_vivos_liquido: 2189,
  total_ovos_predados: 257, total_ovos_descartes: 271, total_filhotes_mortos: 143, total_ovos_nao_nascidos: 775, total_ovos_ninho_perdido: 0, total_ovos_incubados: 3271, ninhos_conferidos: 147,
  total_ovos_encerrados: 8970, total_ovos_em_incubacao: 0, taxa_eclosao_pct: 66.9, taxa_sucesso_nidificacao_pct: 91.2, taxa_predacao_pct: 7.5, bercario_total_entrada: 2062, bercario_total_soltado: 2062, bercario_mortalidade: 0 }

async function abrir(page, pagina, { fech = FECH, comp = null, taxas = TAXAS, taxasUC = TAXAS_UC, tema = 'claro', logos = null, dados = {} } = {}) {
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (/chart\.js@[^/]+\/dist\/chart\.umd(\.min)?\.js$/.test(u.href)) return r.fulfill({ path: path.join(__dirname, 'vendor/chart-4.5.1.umd.min.js') })
    return u.hostname === 'localhost' ? r.continue() : r.abort()
  })
  await page.addInitScript({ path: path.join(__dirname, 'supabase-falso.js') })
  await page.addInitScript(([rpcs, tema, logos]) => {
    localStorage.setItem('siguc_tema', tema)
    window.__LOGOS = logos
    const criar = window.supabase.createClient
    window._rpc = []
    window.supabase = { createClient: (...a) => {
      const c = criar(...a)
      return new Proxy(c, { get: (o, k) => k !== 'rpc' ? o[k] : (nome, p) => {
        window._rpc.push({ nome, p })
        if (nome === 'bio_taxas_temporada' && p.p_uc_id) return Promise.resolve({ data: rpcs.taxas_uc, error: null })
        return nome in rpcs ? Promise.resolve({ data: rpcs[nome], error: null }) : o.rpc(nome, p)
      } })
    } }
  }, [{ bio_relatorio_completo: { kpis: KPIS, ...dados }, bio_fechamento_temporada: fech, bio_analise_complementar: comp, bio_taxas_temporada: taxas, taxas_uc: taxasUC }, tema, logos])
  await page.goto(`${BASE}/pages/${pagina}.html`)
  if (pagina === 'relatorios-biomonitor') await page.getByRole('button', { name: 'Aplicar', exact: true }).click()
}

module.exports = { BASE, FECH, TAXAS, abrir }
