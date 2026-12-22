// ── Painel das UCs estaduais (Gestão › Painel das UCs) ───────────────
// Executar: python3 -m http.server 5500 (na raiz) e
//           npx playwright test tests/painel-ucs.test.js
//
// Dados: tests/fixtures/painel-ucs-dados.json — série REAL de PRODES (2008–2025)
// e focos (2012–2025, 2026 preliminar) das 9 UCs estaduais, como a RPC
// painel_ucs_dados() devolve; o CAR por mês é inventado para o teste.
//
// O que este teste trava:
//  • índice = ha ÷ área × 1.000; ano PRODES sem polígono = 0 (não "sem dado");
//  • ranking pelo índice (Antimary 1º, com 16,80), e não pela área bruta;
//  • tendência pela MESMA conta do Painel de Fogo (pfdTendencia): Rio Gregório,
//    Antimary e Rio Liberdade sobem; Afluente "sem tendência clara";
//  • temporada de focos só com o registro diário = preliminar, fora da comparação;
//  • tela: trocar índice/ordem, abrir uma UC e voltar, período do CAR com link
//    para o relatório CAR na UC, planilha gerada, nada rola de lado no celular.
const fs = require('node:fs')
const path = require('node:path')
const { test, expect } = require('@playwright/test')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')
const DADOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'painel-ucs-dados.json'), 'utf8'))
const ID = Object.fromEntries(DADOS.ucs.map(u => [u.codigo, u.id]))

async function modulo(page) {
  await page.setContent('<!doctype html><html><body></body></html>')
  for (const f of ['grafico-teclado.js', 'painel-fogo-desmatamento.js', 'painel-ucs.js']) await page.addScriptTag({ path: path.join(__dirname, '..', 'js', f) })
}

async function abrir(page, hash = '') {
  await page.route('**/*', route => (new URL(route.request().url()).origin === new URL(BASE).origin ? route.continue() : route.abort()))
  await page.addInitScript({ path: FALSO })
  await page.addInitScript(dados => {
    localStorage.setItem('siguc_tema', 'claro')
    window.__PAINEL = dados
    const orig = window.supabase.createClient
    window.supabase.createClient = (...a) => {
      const c = orig(...a)
      return new Proxy(c, {
        get(t, k) {
          if (k === 'rpc') return (fn, args) => fn === 'painel_ucs_dados'
            ? Promise.resolve(window.__PAINEL_ERRO ? { data: null, error: window.__PAINEL_ERRO } : { data: window.__PAINEL, error: null })
            : t.rpc(fn, args)
          return t[k]
        },
      })
    }
  }, DADOS)
  await page.goto(`${BASE}/pages/painel-ucs.html${hash}`)
  await page.locator('#pucs-titulo').waitFor({ timeout: 20_000 })
}

test('índice, ranking, tendência e temporada preliminar (regras do módulo)', async ({ page }) => {
  await modulo(page)
  const r = await page.evaluate(d => {
    const anos = pucsAnos(d)
    const l = pucsMontar(d, { ano: anos.padrao, comparar: anos.padrao - 1, indice: 'ano' })
    const ord = pucsOrdenar(l, 'indice').map(x => x.codigo)
    const cres = pucsOrdenar(l, 'crescimento').map(x => x.codigo)
    const um = c => l.find(x => x.codigo === c)
    const media = pucsMontar(d, { ano: 2025, comparar: 2024, indice: 'media5' })
    const f2026 = pucsMontar(d, { ano: 2025 }).find(x => x.codigo === 'UC-016').serieFocos.find(p => p.ano === 2026)
    const t = pucsTotais(l)
    return {
      padrao: anos.padrao, ord, cres,
      antimary: { ind: um('UC-016').indice, des: um('UC-016').des, tend: um('UC-016').tend.direcao, var: um('UC-016').desVar },
      chandless: { des: um('UC-008').des, serie: um('UC-008').serie.length },
      afluente: pucsTendenciaTexto(um('UC-017').tend).rotulo,
      subindo: t.subindo.map(x => x.codigo).sort(), caindo: t.caindo.map(x => x.codigo),
      totDes: t.des, totFocos: t.focos, focosVar: t.focosVar,
      mediaAntimary: media.find(x => x.codigo === 'UC-016').indice, f2026,
      japiimVar: pucsVarTexto(um('UC-021').desVar).txt,
      lagoVar: pucsVarTexto(um('UC-009').desVar).txt,
    }
  }, DADOS)
  expect(r.padrao).toBe(2025)                       // último ano com PRODES e temporada fechada
  expect(r.ord[0]).toBe('UC-016')                    // índice, não área bruta (Rio Gregório desmatou menos por ha)
  expect(r.ord.slice(0, 2)).toEqual(['UC-016', 'UC-019'])
  expect(r.antimary.ind).toBeCloseTo(768 / 45715 * 1000, 6)
  expect(r.antimary.tend).toBe('subindo')
  expect(r.antimary.var).toBeCloseTo((768 - 694) / 694 * 100, 6)
  expect(r.chandless.des).toBe(0)                    // ano publicado sem polígono = 0, não "sem dado"
  expect(r.chandless.serie).toBe(18)
  expect(r.afluente).toBe('Sem tendência clara')
  expect(r.subindo).toEqual(['UC-016', 'UC-019', 'UC-020'])
  expect(r.caindo).toEqual(['UC-012'])
  expect(r.cres[0]).toBe('UC-020')                   // +75 ha/ano
  expect(r.totDes).toBeCloseTo(1763, 0)
  expect(r.totFocos).toBe(753)
  expect(r.focosVar).toBeCloseTo((753 - 2230) / 2230 * 100, 6)
  expect(r.mediaAntimary).toBeCloseTo((680 + 688 + 199 + 694 + 768) / 5 / 45715 * 1000, 6)
  expect(r.f2026.parcial).toBe(true)
  expect(r.japiimVar).toBe('-100%')
  expect(r.lagoVar).toBe('—')                      // 0 → 0 não é "0%"
})

test('CAR por período: conta o mês inteiro, aponta o pico e as UCs dele', async ({ page }) => {
  await modulo(page)
  const r = await page.evaluate(d => {
    const p = pucsCarPeriodo(d, '2026-07-01', '2026-12-21')
    return { total: p.total, pico: p.pico.mes, n: p.pico.n, top: p.pico.ucs[0][1], fora: pucsCarPeriodo(d, '2026-07-01', '2026-07-31').total }
  }, DADOS)
  expect(r).toEqual({ total: 171, pico: '2026-08', n: 100, top: 71, fora: 0 })
})

test('tela: ranking, índice de 5 anos, ordem por crescimento e temporada preliminar', async ({ page }) => {
  await abrir(page)
  const primeira = page.locator('#pucs-ranking tbody tr').first()
  await expect(primeira).toContainText('Floresta Estadual do Antimary')
  await expect(primeira).toContainText('16,80')
  await expect(primeira).toContainText('Subindo')
  await expect(page.locator('.pucs-fontes')).toContainText('Temporada 2026: preliminar')
  await page.getByRole('button', { name: 'Média de 5 anos' }).click()
  await expect(page.locator('#pucs-ranking thead')).toContainText('Índice (média 2021–2025)')
  await expect(page.getByRole('button', { name: 'Média de 5 anos' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Crescimento' }).click()
  await expect(page.locator('#pucs-ranking tbody tr').first()).toContainText('Rio Gregório')
  expect(page.url()).toContain('ord=crescimento')
  // ano analisado = 2026 não existe (PRODES não publicado): a lista só oferece anos com dado
  const anos = await page.locator('#pucs-ano option').allTextContents()
  expect(anos[0]).toBe('2025')
})

test('tela: abrir a UC, ler o detalhe e voltar pelo botão e pelo histórico', async ({ page }) => {
  await abrir(page)
  await page.getByRole('button', { name: 'Floresta Estadual do Antimary' }).click()
  await expect(page.locator('#pucs-titulo')).toHaveText('Floresta Estadual do Antimary')
  await expect(page.locator('#pucs')).toContainText('1ª de 9 no índice de desmatamento 2025')
  await expect(page.locator('#pucs')).toContainText('tendência: +63 ha/ano')
  await expect(page.locator('#pucs')).toContainText('O desmatamento subiu em 2025 enquanto os focos caíram')
  await expect(page.locator('a', { hasText: 'Relatório CAR na UC' })).toHaveAttribute('href', new RegExp(`uc=${ID['UC-016']}.*#car`))
  await page.goBack()
  await expect(page.locator('#pucs-titulo')).toHaveText('Painel das UCs estaduais')
  await page.getByRole('button', { name: 'Floresta Estadual do Mogno' }).click()
  await page.getByRole('button', { name: /Voltar ao ranking/ }).click()
  await expect(page.locator('#pucs-titulo')).toHaveText('Painel das UCs estaduais')
})

test('tela: período do CAR muda tabela e frase, e o link leva o período ao CAR na UC', async ({ page }) => {
  await abrir(page, '#de=2026-07-01&ate=2026-12-21')
  await expect(page.locator('#pucs-car-frase')).toContainText('171 inscrição(ões)')
  await expect(page.locator('#pucs-car-frase')).toContainText('ago/2026 (100)')
  const sf = page.locator('#pucs-car tbody tr', { hasText: 'APA Igarapé São Francisco' })
  await expect(sf).toContainText('132')
  await expect(sf.locator('a', { hasText: 'Abrir no CAR na UC' })).toHaveAttribute('href', `relatorios.html?uc=${ID['UC-012']}&inscrito_de=2026-07-01&inscrito_ate=2026-12-21#car`)
  // Possível redeclaração (estoque, migration 386): o número abre a lista no CAR na UC
  await expect(page.locator('#pucs-car thead')).toContainText('Possível redeclaração')
  const red = sf.locator('a', { hasText: /^37$/ })
  await expect(red).toHaveAttribute('href', `relatorios.html?uc=${ID['UC-012']}&redecl=1#car`)
  await expect(page.locator('#pucs-car tfoot')).toContainText('143')
  await page.fill('#pucs-de', '2026-10-01')
  await page.dispatchEvent('#pucs-de', 'change')
  await expect(page.locator('#pucs-car-frase')).toContainText('71 inscrição(ões)')
  expect(page.url()).toContain('de=2026-10-01')
})

test('tela: planilha sai com ranking, série e notas', async ({ page }) => {
  await abrir(page)
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Planilha/ }).click()])
  expect(dl.suggestedFilename()).toBe('painel-ucs_2025.xlsx')
  const buf = fs.readFileSync(await dl.path())
  expect(buf.slice(0, 2).toString()).toBe('PK')
})

test('celular (390 px): nada rola de lado na página', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 })
  await abrir(page)
  const largura = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(largura).toBeLessThanOrEqual(390)
})

test('sem acesso ao grupo Gestão: diz isso, sem quebrar', async ({ page }) => {
  await page.addInitScript(() => { window.__PAINEL_ERRO = { code: '42501', message: 'painel: sem acesso ao grupo Gestão' } })
  await page.route('**/*', route => (new URL(route.request().url()).origin === new URL(BASE).origin ? route.continue() : route.abort()))
  await page.addInitScript({ path: FALSO })
  await page.addInitScript(() => {
    localStorage.setItem('siguc_tema', 'claro')
    const orig = window.supabase.createClient
    window.supabase.createClient = (...a) => { const c = orig(...a); return new Proxy(c, { get: (t, k) => k === 'rpc' ? (fn, args) => fn === 'painel_ucs_dados' ? Promise.resolve({ data: null, error: window.__PAINEL_ERRO }) : t.rpc(fn, args) : t[k] }) }
  })
  await page.goto(`${BASE}/pages/painel-ucs.html`)
  await expect(page.locator('.pucs-aviso')).toHaveText('Você não tem acesso ao grupo Gestão.')
})

async function textoPdf(buf) {
  const { PDFParse } = require('pdf-parse')   // preguiçoso: binding nativo (ver tests/agua-relatorios.test.js)
  const parser = new PDFParse({ data: buf })
  const info = await parser.getInfo(), t = await parser.getText()
  await parser.destroy()
  return { paginas: info.total, texto: t.text }
}

test('PDF do painel: timbre, números, ranking, gráficos vetoriais e CAR', async ({ page }) => {
  await abrir(page, '#de=2026-07-01&ate=2026-12-21')
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('button', { name: 'PDF', exact: true }).click()])
  expect(dl.suggestedFilename()).toBe('painel-ucs_2025.pdf')
  const buf = fs.readFileSync(await dl.path())
  if (process.env.PUCS_SAIDA) fs.writeFileSync(path.join(process.env.PUCS_SAIDA, 'painel-ucs.pdf'), buf)
  const { paginas, texto } = await textoPdf(buf)
  expect(paginas).toBe(4)
  expect(texto).toContain('PAINEL DAS UCS ESTADUAIS')
  expect(texto).toContain('Floresta Estadual do Antimary')
  expect(texto).toContain('16,80')
  expect(texto).toContain('Temporada 2026'.replace('Temporada', 'temporada'))   // fontes: temporada 2026 preliminar
  expect(texto).toContain('FE Rio Gregório')        // texto que só existe DENTRO do SVG (vetor, não imagem)
  expect(texto).toContain('171 inscrição(ões)')
  expect(texto).toContain('Pág. 4/4')
  expect(texto.match(/Total\s/g) || []).toHaveLength(1)   // total da tabela do CAR só uma vez
  expect(texto).not.toContain('pucs-')              // nenhuma classe de tela vazou para o papel
})

test('PDF da ficha da UC: título, tendência e ano a ano', async ({ page }) => {
  await abrir(page, `#uc=${ID['UC-016']}`)
  await expect(page.locator('#pucs-titulo')).toHaveText('Floresta Estadual do Antimary')
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('button', { name: /Exportar a ficha/ }).click()])
  expect(dl.suggestedFilename()).toBe('ficha-uc_uc-016_2025.pdf')
  const buf = fs.readFileSync(await dl.path())
  if (process.env.PUCS_SAIDA) fs.writeFileSync(path.join(process.env.PUCS_SAIDA, 'ficha-uc.pdf'), buf)
  const { paginas, texto } = await textoPdf(buf)
  expect(paginas).toBe(1)   // a ficha cabe numa folha (tabela ano a ano inteira)
  expect(texto).toContain('FICHA DA UC')
  expect(texto).toContain('1ª de 9')
  expect(texto).toContain('tendência: +63 ha/ano')
  expect(texto).toContain('ANO A ANO')
})

test('papel: classe de tema vira cor fixa, sem atributo repetido', async ({ page }) => {
  await modulo(page)
  await page.addScriptTag({ path: path.join(__dirname, '..', 'js', 'painel-ucs-pdf.js') })
  const r = await page.evaluate(d => {
    const l = pucsMontar(d, { ano: 2025, comparar: 2024 })
    const svgs = [pucsTendenciaSVG(l), pucsHalteresSVG(l, { a: x => x.desComp, b: x => x.des, cor: '#166534', un: 'ha', anoA: 2024, anoB: 2025, rotulo: 'x' }),
      pucsBarrasSVG(l[3].serie, { cor: '#166534', un: 'ha', rotulo: 'x', tend: l[3].tend })].map(pupdfSvgPapel)
    return svgs.map(s => ({ erro: !!new DOMParser().parseFromString(s, 'image/svg+xml').querySelector('parsererror'), classe: /class="pucs/.test(s) }))
  }, DADOS)
  for (const x of r) expect(x).toEqual({ erro: false, classe: false })
})
