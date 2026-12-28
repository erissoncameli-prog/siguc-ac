// App Frota: atualização sem baixar APK (js/frota-atualiza.js). Página real + plugin LiveUpdate de mentira. A troca de verdade, num
// Android, é conferida por app-frota/scripts/conferir-atualizacao.mjs (workflow "Frota APK (conferir)").
const { test, expect } = require('@playwright/test')
const F = require('./fixtures/frota-servidor-falso')

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, actionTimeout: 8000 })
test.describe.configure({ timeout: 60000 })

// O plugin, como o de verdade se comporta: baixado ≠ em uso; a troca vale na próxima abertura; quem não chama ready() volta para o APK.
function plugin({ apk, semPlugin }) {
  const S = 'sim', ler = () => JSON.parse(localStorage.getItem(S) || '{"tem":[],"bloq":[]}'), por = x => localStorage.setItem(S, JSON.stringify({ ...ler(), ...x }))
  window.FROTA_BUILD = `v${ler().atual || apk} (app)`
  window.__n = { ready: 0, reload: 0, baixou: [] }
  const LiveUpdate = {
    ready: async () => { window.__n.ready++; const s = ler(); por({ rollback: false, antes: s.atual || null }); return { rollback: !!s.rollback, previousBundleId: s.antes || null, currentBundleId: s.atual || null } },
    getDownloadedBundles: async () => ({ bundleIds: ler().tem }), getCurrentBundle: async () => ({ bundleId: ler().atual || null }), getNextBundle: async () => ({ bundleId: ler().prox || null }),
    getBlockedBundles: async () => ({ bundleIds: ler().bloq }), clearBlockedBundles: async () => por({ bloq: [] }),
    deleteBundle: async ({ bundleId }) => por({ tem: ler().tem.filter(x => x !== bundleId) }), setNextBundle: async ({ bundleId }) => por({ prox: bundleId }),
    downloadBundle: async o => { window.__n.baixou.push(o); if (window.__falha) throw new Error(window.__falha); por({ tem: [...ler().tem, o.bundleId] }) },
    reload: async () => { window.__n.reload++; por({ atual: ler().prox }); location.reload() },
  }
  window.Capacitor = { isNativePlatform: () => true, Plugins: { App: { addListener() {}, minimizeApp() {}, getInfo: async () => ({ version: apk }) }, ...(semPlugin ? {} : { LiveUpdate }) } }
  window.__aberto = []; window.open = u => { window.__aberto.push(u) }
}
async function abrir(page, { apk = '0.0.42', semPlugin, nova, min = '0.0.42', web = true, srv = F.criar(), navegador, semEntrar } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const pedidos = []
  if (!navegador) await page.addInitScript(plugin, { apk, semPlugin })
  await F.instalar(page, srv)
  const site = { nova, min, web, fora: false }
  await page.route('**/api/apk-latest*', r => {
    pedidos.push(r.request().url())
    return site.fora ? r.abort() : r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: { versao: site.nova || apk, apk: 'https://exemplo.invalid/siguc-frota.apk', web: site.web ? { url: 'https://exemplo.invalid/web.zip', nativo_min: site.min, assinatura: 'ass' } : null } })
  })
  if (!semEntrar) await F.entrar(page)
  return { srv, pedidos, site }
}
const procurar = (page, manual) => page.evaluate(m => fatProcurar(m).then(r => r && r.estado), manual)
const soltar = page => page.evaluate(() => fatGuardar({ visto: 0 })) // passou a hora de espera
const reabrir = async page => { await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('sim')); if (s) localStorage.setItem('sim', JSON.stringify({ ...s, atual: s.prox })) }); await page.reload(); await F.pin(page) }
const versao = page => page.evaluate(() => fVersaoAtualApp())
const n = page => page.evaluate(() => window.__n)
const sim = page => page.evaluate(() => JSON.parse(localStorage.getItem('sim')))
const perfil = page => page.locator('.fm-aba[data-tab="perfil"]').click()

test('baixa por trás com a assinatura, não troca com o app aberto e entra na abertura seguinte', async ({ page }) => {
  const { site } = await abrir(page, { nova: '0.0.43' })
  expect(await procurar(page)).toBe('pronta')
  expect((await n(page)).baixou).toEqual([{ url: 'https://exemplo.invalid/web.zip', bundleId: '0.0.43', signature: 'ass' }])
  expect(await versao(page)).toBe('0.0.42'); expect((await n(page)).reload).toBe(0)
  await perfil(page)
  await expect(page.locator('#fm-cfg-versao')).toHaveText('Versão 0.0.42. A nova entra na próxima vez que você abrir')
  await expect(page.locator('.fm-nova button')).toHaveText('Versão nova pronta. Toque para usar.')
  await reabrir(page)
  expect(await versao(page)).toBe('0.0.43')
  // a versão seguinte baixa de novo, e a que ficou velha sai do celular
  site.nova = '0.0.44'; await soltar(page); expect(await procurar(page)).toBe('pronta')
  await reabrir(page)
  await expect.poll(async () => (await sim(page)).tem).toEqual(['0.0.44'])
})

test('sozinho, procura no máximo uma vez por hora; já na mais nova, não baixa nada', async ({ page }) => {
  const { pedidos } = await abrir(page)
  expect(await procurar(page)).toBe('em-dia')
  expect(await procurar(page)).toBe(null)
  expect(pedidos).toHaveLength(1); expect((await n(page)).baixou).toEqual([])
  await perfil(page); await page.getByText('Procurar atualização').click()
  await expect(page.getByText('Você já está na versão mais nova (0.0.42).')).toBeVisible()
})

test('com viagem em andamento não procura sozinho; se a pessoa pedir, procura e troca na hora', async ({ page }) => {
  const srv = F.criar(); Object.assign(srv.viagens[0], { status: 'em_andamento', checkout_em: F.H(-1), km_saida: 48210 })
  const { pedidos } = await abrir(page, { srv, nova: '0.0.43' })
  await expect(page.locator('.fin-heroi')).toContainText('Parque Chandless')
  expect(await procurar(page)).toBe(null); expect(pedidos).toEqual([])
  await perfil(page); await page.getByText('Procurar atualização').click()
  await page.locator('.fm-folha.aberto').getByRole('button', { name: 'Usar agora' }).click()
  await page.locator('#fm-pin-tela').waitFor()
  await expect.poll(() => versao(page)).toBe('0.0.43')
})

test('avisa que abriu já na tela do PIN e na de login, sem esperar a pessoa', async ({ page, context }) => {
  await abrir(page); await page.reload(); await page.locator('#fm-pin-tela').waitFor()
  expect((await n(page)).ready).toBe(1)
  const outra = await context.newPage(); await outra.route('**/api/apk-latest*', r => r.abort())
  await abrir(outra, { semEntrar: true })
  await outra.addInitScript(() => { sessionStorage.setItem('__sessao', 'acabou'); localStorage.removeItem('siguc-frota-session') })
  await outra.goto(F.URL || '/pages/frota-app.html'); await outra.locator('#tela-login-frota').waitFor()
  expect((await n(outra)).ready).toBe(1)
})

test('versão que não abre: volta para a última boa, não insiste sozinho e tenta de novo se a pessoa pedir', async ({ page }) => {
  const { site } = await abrir(page, { nova: '0.0.43' })
  await procurar(page); await reabrir(page)
  expect(await versao(page)).toBe('0.0.43')
  site.nova = '0.0.44'; await soltar(page); await procurar(page)
  // a 0.0.44 não chamou ready(): o plugin voltou para o APK e a bloqueou
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('sim')); localStorage.setItem('sim', JSON.stringify({ ...s, atual: null, prox: null, rollback: true, antes: '0.0.44', bloq: ['0.0.44'] })); localStorage.removeItem('siguc_frota_atualizacao') }) // o que o app anotou pode não ter ido para o disco
  await page.reload()
  await expect.poll(() => versao(page).catch(() => null)).toBe('0.0.43')
  await F.pin(page); await soltar(page)
  expect(await procurar(page)).toBe('recusada')
  expect((await sim(page)).prox).toBe('0.0.43')
  expect(await procurar(page, true)).toBe('pronta')
})

test('baixou e o app fechou antes de marcar para a próxima: usa o que já baixou', async ({ page }) => {
  await abrir(page)
  await page.evaluate(() => localStorage.setItem('sim', JSON.stringify({ tem: ['0.0.43', '0.0.9'], bloq: [] })))
  await page.reload()
  await expect.poll(() => versao(page).catch(() => null)).toBe('0.0.43')
  await expect.poll(async () => (await sim(page)).tem).toEqual(['0.0.43'])
})

test('se a última boa também não abrir, fica na do APK, sem ficar indo e voltando', async ({ page }) => {
  await abrir(page, { nova: '0.0.43' })
  await procurar(page); await reabrir(page)
  expect(await versao(page)).toBe('0.0.43')
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('sim')); localStorage.setItem('sim', JSON.stringify({ ...s, atual: null, prox: null, rollback: true, antes: '0.0.43', bloq: ['0.0.43'] })) })
  await page.reload(); await F.pin(page)
  expect(await versao(page)).toBe('0.0.42'); expect((await n(page)).reload).toBe(0)
})

test('assinatura que não confere não é tentada de novo; queda de rede é', async ({ page }) => {
  const { site } = await abrir(page, { nova: '0.0.43' })
  const falha = m => page.evaluate(x => { window.__falha = x }, m)
  await falha('timeout'); expect(await procurar(page)).toBe(null)
  await soltar(page); await falha(null); expect(await procurar(page)).toBe('pronta')
  site.nova = '0.0.44'; await soltar(page); await falha('Signature verification failed.'); expect(await procurar(page)).toBe(null)
  await soltar(page); await falha(null); expect(await procurar(page)).toBe('recusada')
  expect((await sim(page)).tem).toEqual(['0.0.43'])
})

test('pacote que precisa de Android novo: oferece o APK uma vez, e nunca por cima de uma etapa aberta', async ({ page }) => {
  await abrir(page, { nova: '0.0.50', min: '0.0.50' })
  await page.evaluate(() => { fmFolha({ titulo: 'Algo pela metade', corpo: '' }) })
  expect(await procurar(page)).toBe('apk')
  await expect(page.locator('.fm-folha.aberto')).toHaveCount(1)
  await page.locator('.fm-folha.aberto .modal-close').click()
  await soltar(page); await procurar(page)
  await expect(page.locator('.fm-folha.aberto')).toContainText('Versão 0.0.50')
  await page.getByRole('button', { name: 'Baixar', exact: true }).click()
  expect(await page.evaluate(() => window.__aberto)).toEqual(['https://exemplo.invalid/siguc-frota.apk'])
  await expect(page.locator('.fm-folha.aberto')).toHaveCount(0)
  await soltar(page); await procurar(page)
  await expect(page.locator('.fm-folha.aberto')).toHaveCount(0)
  expect((await n(page)).baixou).toEqual([])
  // a pergunta é uma só; a faixa do alto fica, inclusive na abertura seguinte, até a pessoa instalar
  await page.reload(); await F.pin(page)
  await expect(page.locator('.fm-nova button')).toHaveText('Versão nova do app. Toque para baixar.')
  await page.locator('.fm-nova button').click()
  await expect(page.locator('.fm-folha.aberto')).toContainText('Versão 0.0.50')
})

test('a faixa troca para a versão pronta num toque', async ({ page }) => {
  await abrir(page, { nova: '0.0.43' })
  await expect(page.locator('.fm-nova button')).toHaveCount(0)
  await procurar(page)
  await page.locator('.fm-nova button').click()
  await expect.poll(() => versao(page).catch(() => null)).toBe('0.0.43')
  await F.pin(page)
  await expect(page.locator('.fm-nova button')).toHaveCount(0)
})

test('Release sem pacote de telas e APK sem o plugin também caem no APK', async ({ page, context }) => {
  await abrir(page, { nova: '0.0.43', web: false }); expect(await procurar(page)).toBe('apk')
  const outra = await context.newPage()
  await abrir(outra, { nova: '0.0.43', semPlugin: true }); expect(await procurar(outra, true)).toBe('apk')
})

test('volta ao app depois de 5 minutos com versão pronta: abre nela; com uma etapa aberta, não', async ({ page }) => {
  await abrir(page, { nova: '0.0.43' }); await procurar(page)
  const sumirPor = min => page.evaluate(m => {
    const por = v => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')) }
    const agora = Date.now; por(true); Date.now = () => agora() + m * 60e3; por(false); Date.now = agora
  }, min)
  await sumirPor(2); await page.waitForTimeout(200); expect((await n(page)).reload).toBe(0)
  await page.evaluate(() => { fmFolha({ titulo: 'Algo pela metade', corpo: '' }) })
  await sumirPor(6); await F.pin(page); expect(await versao(page)).toBe('0.0.42')
  await page.locator('.fm-folha.aberto .modal-close').click()
  await sumirPor(6); await expect.poll(() => versao(page).catch(() => null)).toBe('0.0.43')
  await page.locator('#fm-pin-tela').waitFor()
})

test('banco interno de uma versão mais nova, desfeita: o app antigo abre e lê o que estava guardado', async ({ page }) => {
  await abrir(page)
  await page.evaluate(async () => {
    await fOfflineSetConfig('prova', 'aqui')
    await new Promise((ok, nao) => { const r = indexedDB.open('siguc_frota_v1', 7); r.onupgradeneeded = () => r.result.createObjectStore('nova'); r.onsuccess = () => { r.result.close(); ok() }; r.onerror = nao })
  })
  await page.reload(); await F.pin(page)
  await expect(page.locator('.fin-heroi')).toContainText('Parque Chandless')
  expect(await page.evaluate(() => fOfflineGetConfig('prova'))).toBe('aqui')
})

test('no navegador nada disso age', async ({ page }) => {
  const { pedidos } = await abrir(page, { navegador: true, nova: '9.9.9' })
  expect(await procurar(page, true)).toBe(null)
  await page.evaluate(() => fatPronto()); expect(pedidos).toEqual([])
})
