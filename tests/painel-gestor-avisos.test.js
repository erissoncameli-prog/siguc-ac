// ── Painel do Gestor: só avisos do DEUC (migration 391) ──
// Executar: npx playwright test tests/painel-gestor-avisos.test.js   (servidor estático na raiz, porta 5500)
// Alerta de ninho (DEBIO), frota e cota de rio não aparecem no Painel. O filtro é feito no SERVIDOR: no cliente,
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
  await page.addInitScript(() => {
    localStorage.setItem('siguc_tema', 'claro')
    const aviso = (id, tipo, titulo) => ({ id, tipo, titulo, mensagem: titulo, status: 'enviada', criado_em: '2026-11-13T12:00:00Z' })
    // 250 alertas de ninho mais recentes que o único aviso do DEUC
    const base = [...Array.from({ length: 250 }, (_, i) => aviso('q' + i, 'alerta_quelonios', 'Predação no ninho ' + i)),
      aviso('f1', 'frota', 'Viagem solicitada'), aviso('b1', 'biomonitor', 'Cautela pendente'), aviso('h1', 'hidro', 'Cota de alerta'),
      aviso('c1', 'car', 'CAR novo na UC')]
    const consulta = () => {
      let d = base.slice()
      const q = {
        not(col, op, v) { if (op === 'in') { const l = v.slice(1, -1).split(','); d = d.filter(n => !l.includes(n[col])) } return q },
        limit(n) { d = d.slice(0, n); return q },
        then: (ok, er) => Promise.resolve({ data: d, error: null }).then(ok, er),
      }
      for (const k of ['select', 'order', 'eq', 'neq']) q[k] = () => q
      return q
    }
    const orig = window.supabase.createClient
    window.supabase.createClient = (...a) => new Proxy(orig(...a), {
      get: (t, k) => k === 'from' ? nome => nome === 'notificacoes' ? consulta() : t.from(nome) : t[k],
    })
  })
  await page.goto(`${BASE}/pages/painel-gestor.html`)
  await expect(page.locator('.notif-card')).toHaveCount(1)
  await expect(page.locator('.notif-card')).toContainText('CAR novo na UC')
  await expect(page.locator('#kpi-total')).toHaveText('1')
})
