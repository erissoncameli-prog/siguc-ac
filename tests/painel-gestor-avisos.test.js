// ── Painel do Gestor: só avisos do DEUC (migration 391) ──
// Executar: npx playwright test tests/painel-gestor-avisos.test.js   (servidor estático na raiz, porta 5500)
// Alerta de ninho (DEBIO), frota, cota de rio, LGPD e credenciamento não aparecem no Painel. O filtro é feito no SERVIDOR: no cliente,
// os alertas de quelônios ocupariam o limite de 200 linhas e esconderiam os avisos do DEUC.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })

test('avisos de outros departamentos ficam fora e não escondem os do DEUC', async ({ page }) => {
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript({ path: path.join(__dirname, 'fixtures', 'supabase-falso.js') })
  await page.addInitScript({ path: path.join(__dirname, 'fixtures', 'filtro-or.js') })
  await page.addInitScript(() => {
    localStorage.setItem('siguc_tema', 'claro')
    const aviso = (id, tipo, titulo, mais = {}) => ({ id, tipo, titulo, ...mais, mensagem: titulo, status: 'enviada', criado_em: '2026-11-13T12:00:00Z' })
    // 250 alertas de ninho mais recentes que o único aviso do DEUC
    const base = [...Array.from({ length: 250 }, (_, i) => aviso('q' + i, 'alerta_quelonios', 'Predação no ninho ' + i)),
      aviso('f1', 'frota', 'Viagem solicitada'), aviso('b1', 'biomonitor', 'Cautela pendente'), aviso('h1', 'hidro', 'Cota de alerta'),
      aviso('l1', 'sistema', 'Revisão anual LGPD', { meta: { modulo: 'lgpd' } }), aviso('k1', 'sistema', 'Credenciamento vence: Brigadas', { meta: { subtipo: 'credenciamento_vencimento' } }),
      aviso('s1', 'sistema', 'Pedido de acesso', { remetente_id: 'u3', meta: { modulo: 'socio' } }), aviso('n1', 'tipo_futuro', 'Outro setor'),
      aviso('c1', 'car', 'CAR novo na UC'), aviso('i1', 'sistema', 'Prazo do IMAC', { meta: { modulo: 'imac' } }),
      aviso('p1', 'sistema', 'Nova pesquisa', { meta: { pesquisa_id: 'x' } }), aviso('m1', 'sistema', 'Escrito à mão', { remetente_id: 'u2' })]
    const consulta = () => {
      let d = base.slice()
      const q = {
        or(f) { d = d.filter(window.filtroOr(f)); return q },
        limit(n) { d = d.slice(0, n); return q },
        then: (ok, er) => Promise.resolve({ data: d, error: null }).then(ok, er),
      }
      for (const k of ['select', 'order', 'eq', 'neq', 'not']) q[k] = () => q
      return q
    }
    const orig = window.supabase.createClient
    window.supabase.createClient = (...a) => new Proxy(orig(...a), {
      get: (t, k) => k === 'from' ? nome => nome === 'notificacoes' ? consulta() : t.from(nome) : t[k],
    })
  })
  await page.goto(`${BASE}/pages/painel-gestor.html?visao=avisos`)
  const cards = page.locator('.notif-card')
  await expect(cards).toHaveCount(4)
  for (const t of ['CAR novo na UC', 'Prazo do IMAC', 'Nova pesquisa', 'Escrito à mão']) await expect(cards.filter({ hasText: t })).toHaveCount(1)
  await expect(page.locator('#kpi-total')).toHaveText('4')

  // sem ?visao= o Painel abre nas Demandas ao IMAC, com o número de avisos à vista
  await page.goto(`${BASE}/pages/painel-gestor.html`)
  await expect(page.locator('.imd-modo-b.on')).toContainText('Demandas ao IMAC')
  await expect(page.locator('#imd-raiz')).toBeVisible()
  await expect(page.locator('#pg-avisos')).toBeHidden()
  await expect(page.locator('#pg-n-avisos')).toHaveText('4')
  await page.locator('.imd-modo-b[data-modo="avisos"]').click()
  await expect(cards).toHaveCount(4)
  await expect(page).toHaveURL(/visao=avisos/)
})
