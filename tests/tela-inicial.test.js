// Fotos e vídeos da tela de entrada: o que o público vê (index.html) e o cadastro (Configurações › Tela inicial).
// Vídeo de teste em WebM: o Chromium dos testes não toca H.264.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
test.describe.configure({ mode: 'parallel' })

const FALSO = path.join(__dirname, 'fixtures', 'supabase-falso.js')
const VIDEO = path.join(__dirname, 'fixtures', 'tela-inicial', 'vermelho.webm')
const NO_AR = '/tests/fixtures/tela-inicial/', VIDEO_SOM = NO_AR + 'azul-com-som.webm'
const FOTO = path.join(__dirname, '..', 'data', 'tela-inicial', 'borboleta-panacea.webp')
const LOCAL = '/data/tela-inicial/', NUVEM = 'https://atqtybcsvepdabsvgaly.supabase.co/storage/v1/object/public/tela-inicial/'
const foto = (n, extra = {}) => ({ tipo: 'foto', url: LOCAL + n + '.webp', legenda: 'Foto ' + n, credito: 'Autor ' + n, ...extra })
const DUAS = [foto('sagui-imperador', { foco: 'esquerda' }), foto('floresta-com-bambu')]

const soLocal = page => page.route('**/*', r => {
  const u = new URL(r.request().url())
  return u.origin === new URL(BASE).origin || ['blob:', 'data:'].includes(u.protocol) ? r.continue() : r.abort()
})

// ── Página de entrada ─────────────────────────────────────────────────────────
async function entrada(page, itens, { relogio = false, resposta = 'ok', logos = null } = {}) {
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  if (relogio) await page.clock.install()
  await soLocal(page)
  await page.route('**/supabase-js@2', r => r.fulfill({ contentType: 'text/javascript', body: `
    window.__PEDIDOS = []
    window.supabase = { createClient: () => ({ auth: { getSession: async () => ({ data: { session: null } }) }, rpc: async () => ({ data: null }),
      from: t => ({ select(c) { window.__PEDIDOS.push(t + ':' + c); return this }, eq() { return this },
        maybeSingle: async () => ${resposta === 'ok' ? `({ data: { tela: ${JSON.stringify(itens && { itens })}, logos: ${JSON.stringify(logos)} } })` : `{ throw new Error('sem rede') }`} }) }) }` }))
  await page.route('**/js/env-loader.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.loadEnv = async () => ({ supabaseUrl: 'http://x', supabaseKey: 'k' })` }))
  await page.goto(BASE + '/index.html')
  return erros
}
const legenda = page => page.locator('#ti-texto .ti-legenda')

test('entrada: passa as fotos cadastradas, com legenda e crédito, e pede só o necessário', async ({ page }) => {
  const erros = await entrada(page, DUAS, { relogio: true })
  await expect(legenda(page)).toHaveText('Foto sagui-imperador')
  await expect(page.locator('#ti-texto .ti-credito')).toHaveText('Autor sagui-imperador')
  await expect(page.locator('.ti-ativo')).toHaveCSS('object-position', '15% 50%')
  await page.clock.runFor(6100)
  await expect(legenda(page)).toHaveText('Foto floresta-com-bambu')
  await expect(page.locator('.ti-ativo')).toHaveAttribute('alt', 'Foto floresta-com-bambu')
  await page.clock.runFor(6100)
  await expect(legenda(page)).toHaveText('Foto sagui-imperador')
  expect(await page.evaluate(() => window.__PEDIDOS)).toEqual(['config_sistema:tela:dados->tela_inicial,logos:dados->logos'])
  expect(erros).toEqual([])
})

test('entrada: parar segura a imagem, os pontos trocam e as setas não mexem enquanto se digita', async ({ page }) => {
  await entrada(page, DUAS, { relogio: true })
  await expect(legenda(page)).toHaveText('Foto sagui-imperador')
  await page.getByRole('button', { name: 'Parar as imagens' }).click()
  await page.clock.runFor(20000)
  await expect(legenda(page)).toHaveText('Foto sagui-imperador')
  await page.getByRole('button', { name: /Mostrar a foto 2 de 2/ }).click()
  await expect(legenda(page)).toHaveText('Foto floresta-com-bambu')
  await expect(page.locator('.ti-ponto[aria-current]')).toHaveCount(1)
  await page.locator('#inp-email').fill('ab')
  await page.locator('#inp-email').press('ArrowLeft')
  await expect(legenda(page)).toHaveText('Foto floresta-com-bambu')
  await page.locator('#inp-email').blur()
  await page.keyboard.press('ArrowLeft')
  await expect(legenda(page)).toHaveText('Foto sagui-imperador')
  for (const b of await page.locator('#ti-controles button').all()) { const c = await b.boundingBox(); expect(Math.min(c.width, c.height)).toBeGreaterThanOrEqual(24) }
})

test('entrada: o vídeo toca sem som até o fim e passa para o próximo', async ({ page }) => {
  await entrada(page, [{ tipo: 'video', url: NO_AR + 'vermelho.webm', capa: LOCAL + 'sagui-imperador.webp', legenda: 'Vídeo' }, foto('floresta-com-bambu')])
  await expect(legenda(page)).toHaveText('Vídeo')
  const fim = page.locator('video.ti-ativo').evaluate(v => new Promise(ok => v.addEventListener('ended', () => ok([v.muted, v.playsInline, v.loop, v.currentTime > 1]))))
  expect(await fim).toEqual([true, true, false, true])   // tocou de verdade, até acabar
  await expect(legenda(page)).toHaveText('Foto floresta-com-bambu', { timeout: 5000 })
})

test('entrada: vídeo com som ganha o botão de ligar; ao acabar, o som se desliga', async ({ page }) => {
  await entrada(page, [{ tipo: 'video', url: VIDEO_SOM, legenda: 'Com som' }])
  const v = page.locator('video.ti-ativo'), ligar = page.getByRole('button', { name: 'Ligar o som' }), desligar = page.getByRole('button', { name: 'Desligar o som' })
  await expect(ligar).toBeVisible()
  expect(await v.evaluate(v => v.muted)).toBe(true)
  const c = await ligar.boundingBox(); expect(Math.min(c.width, c.height)).toBeGreaterThanOrEqual(24)
  await ligar.click()
  await expect(desligar).toBeVisible()
  expect(await v.evaluate(v => [v.muted, v.paused])).toEqual([false, false])
  await expect(ligar).toBeVisible({ timeout: 6000 })   // acabou: volta a tocar, sem som
  await expect.poll(() => v.evaluate(v => [v.muted, v.paused, v.loop])).toEqual([true, false, true])
})

test('entrada: ligar o som com a imagem parada faz o vídeo tocar; trocar de item desliga', async ({ page }) => {
  await entrada(page, [{ tipo: 'video', url: VIDEO_SOM, legenda: 'Com som' }, foto('floresta-com-bambu')])
  const ligar = page.getByRole('button', { name: 'Ligar o som' })
  await expect(ligar).toBeVisible()
  await page.getByRole('button', { name: 'Parar as imagens' }).click()
  await ligar.click()
  await expect(page.getByRole('button', { name: 'Parar as imagens' })).toBeVisible()
  expect(await page.locator('video.ti-ativo').evaluate(v => [v.muted, v.paused])).toEqual([false, false])
  await page.getByRole('button', { name: /Mostrar a foto 2 de 2/ }).click()
  await expect(legenda(page)).toHaveText('Foto floresta-com-bambu')
  await expect(page.locator('.ti-som')).toHaveCount(0)
  expect(await page.evaluate(() => [...document.querySelectorAll('video')].every(v => v.muted && v.paused))).toBe(true)
})

// cor dos pontos cheios de uma faixa da logo desenhada na página (x de 0 a 1)
const corDaLogo = (img, x0, x1) => img.evaluate((i, [a, b]) => { const c = document.createElement('canvas'), w = c.width = i.naturalWidth, h = c.height = i.naturalHeight, g = c.getContext('2d'); g.drawImage(i, 0, 0); const p = g.getImageData(w * a | 0, 0, w * (b - a) | 0, h).data, s = new Set(); for (let n = 0; n < p.length; n += 4) if (p[n + 3] > 250) s.add([p[n] >> 4, p[n + 1] >> 4, p[n + 2] >> 4].join()); return s.size }, [x0, x1])

test('entrada: as logos ficam soltas na imagem, com letras claras e o brasão nas cores dele', async ({ page }) => {
  const LOGOS = '/scripts/filme-pesquisa/'
  await entrada(page, DUAS, { logos: { governo_url: LOGOS + 'logoGoverno.png', secretaria_url: LOGOS + 'logoSecr.png' } })
  const topo = page.locator('#logos-topo'), acre = topo.locator('img').first(), sema = topo.locator('img').last()
  await expect(topo).toHaveClass(/sem-placa/)
  await expect(topo).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  expect(await corDaLogo(sema, 0, .5)).toBe(1)               // SEMA: uma cor só, a clara
  expect(await corDaLogo(acre, .56, 1)).toBe(1)              // GOVERNO DO ACRE
  expect(await corDaLogo(acre, 0, .5)).toBeGreaterThan(40)   // o brasão continua colorido
  expect(await sema.evaluate(i => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return [...g.getImageData(c.width * .0 + 40, c.height * .5 | 0, 200, 1).data].filter((_, n) => n % 4 === 0).some(v => v > 240) })).toBe(true)
})

test('entrada: logo com fundo cheio, que não dá para clarear, continua na placa branca', async ({ page }) => {
  await entrada(page, DUAS, { logos: { governo_url: '/scripts/filme-pesquisa/logoGoverno.png', secretaria_url: LOCAL + 'sagui-imperador.webp' } })
  await expect(page.locator('#logos-topo img')).toHaveCount(2)
  await expect(page.locator('#logos-topo')).not.toHaveClass(/sem-placa/)
  await expect(page.locator('#logos-topo')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
})

test('entrada: no celular o título do sistema dá lugar ao vídeo e volta na foto', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await entrada(page, [{ tipo: 'video', url: NO_AR + 'vermelho.webm', legenda: 'Vídeo', credito: 'Autor do vídeo' }, foto('floresta-com-bambu')])
  await expect(legenda(page)).toHaveText('Vídeo')
  await expect(page.locator('.proj-nome')).toBeHidden()
  await expect(legenda(page)).toBeHidden()
  await expect(page.locator('#ti-texto .ti-credito')).toBeVisible()
  await expect(page.locator('.ti-som')).toHaveCount(0)   // este vídeo não tem som
  await expect(legenda(page)).toHaveText('Foto floresta-com-bambu', { timeout: 5000 })
  await expect(page.locator('.proj-nome')).toBeVisible()
})

test('entrada: arquivo que não abre é pulado; texto do cadastro nunca vira HTML', async ({ page }) => {
  const erros = await entrada(page, [foto('nao-existe'), { tipo: 'video', url: LOCAL + 'nao.webm' }, foto('sagui-imperador', { legenda: '<img src=x onerror=alert(1)>' })])
  await expect(legenda(page)).toHaveText('<img src=x onerror=alert(1)>')
  await expect(page.locator('#ti-texto img')).toHaveCount(0)
  expect(erros).toEqual([])
})

test('entrada: com "reduzir movimento" nasce parada, e a pessoa pode ligar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await entrada(page, DUAS, { relogio: true })
  await expect(legenda(page)).toHaveText('Foto sagui-imperador')
  await page.clock.runFor(20000)
  await expect(legenda(page)).toHaveText('Foto sagui-imperador')
  await expect(page.locator('.ti-item')).toHaveCount(1)   // nem baixa a próxima
  await page.getByRole('button', { name: 'Passar as imagens' }).click()
  await page.clock.runFor(6100)
  await expect(legenda(page)).toHaveText('Foto floresta-com-bambu')
})

test('entrada: sem cadastro ou sem internet, o login continua inteiro; a cópia do aparelho pinta na hora', async ({ page }) => {
  const erros = await entrada(page, null, { resposta: 'erro' })
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeEnabled()
  await expect(page.locator('.ti-item')).toHaveCount(0)
  await expect(page.locator('#ti-controles')).toBeHidden()
  const caixa = await page.locator('.projeto-info').boundingBox(), tela = page.viewportSize()
  expect(tela.height - caixa.y - caixa.height).toBeLessThan(40)   // sem logos, a caixa fica embaixo, não sobe
  await page.evaluate(i => localStorage.setItem('siguc_tela_inicial', JSON.stringify({ tela: { itens: i }, logos: null })), DUAS)
  await page.reload()
  await expect(legenda(page)).toHaveText('Foto sagui-imperador')
  expect(erros).toEqual([])
})

for (const largura of [1366, 390, 320]) test(`entrada: nada corta nem rola de lado em ${largura} px`, async ({ page }) => {
  await page.setViewportSize({ width: largura, height: 640 })
  await entrada(page, DUAS)
  await expect(legenda(page)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  const esq = await page.locator('.painel-esq').boundingBox(), dir = await page.locator('.painel-dir').boundingBox(), c = await page.locator('#ti-controles').boundingBox()
  expect(c.y + c.height).toBeLessThanOrEqual(largura > 900 ? esq.y + esq.height : dir.y)   // a folha branca não cobre os botões
})

test('o site deixa tocar o vídeo guardado no sistema (CSP)', () => {
  const v = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'))
  const geral = v.headers.find(h => h.source.startsWith('/((?!')).headers.find(h => h.key === 'Content-Security-Policy').value
  const media = geral.split(';').find(x => x.trim().startsWith('media-src'))
  expect(media).toContain('https://atqtybcsvepdabsvgaly.supabase.co')
  expect(media).toContain('blob:')   // prévia do vídeo ainda não publicado
})

// ── Cadastro ──────────────────────────────────────────────────────────────────
async function cadastro(page, itens = DUAS) {
  await page.addInitScript(() => localStorage.setItem('siguc_tema', 'claro'))
  await page.addInitScript({ path: FALSO })
  await page.addInitScript(itens => {
    const criar = window.supabase.createClient
    window.__BANCO = { dados: { governo: { nome: 'Governo' }, logos: { governo_url: null }, tela_inicial: { itens } }, subiu: [], apagou: [], rpc: [], falhar: '' }
    window.supabase.createClient = (...a) => new Proxy(criar(...a), { get(alvo, k) {
      const B = window.__BANCO
      if (k === 'from') return t => t !== 'config_sistema' ? alvo.from(t) : {
        select() { return this }, eq() { return this }, single: async () => ({ data: { dados: structuredClone(B.dados) }, error: null }),
        upsert: async l => { B.dados = l.dados; return { error: null } } }
      if (k === 'rpc') return (n, p) => n !== 'tela_inicial_salvar' ? alvo.rpc(n, p) : (async () => {
        B.rpc.push(p.p_itens)
        if (B.falhar === 'rpc') return { data: null, error: { message: 'tela: Recusado pelo banco.' } }
        B.dados.tela_inicial = { itens: p.p_itens }; return { data: B.dados.tela_inicial, error: null } })()
      if (k === 'storage') return { from: b => ({
        upload: async (nome, arq, o) => { if (B.falhar === 'subir') return { error: { message: 'Failed to fetch' } }; B.subiu.push({ b, nome, tipo: arq.type, bytes: arq.size, cache: o.cacheControl }); return { error: null } },
        getPublicUrl: nome => ({ data: { publicUrl: `https://atqtybcsvepdabsvgaly.supabase.co/storage/v1/object/public/${b}/${nome}` } }),
        remove: async l => { B.apagou.push(...l); return { error: null } } }) }
      return alvo[k]
    } })
  }, itens)
  await soLocal(page)
  await page.goto(BASE + '/pages/configuracoes.html')
  await page.click('[data-aba="tela-inicial"]')
}
const banco = page => page.evaluate(() => window.__BANCO)
const itensDaTela = page => page.locator('.tin-item [data-campo="legenda"]').evaluateAll(l => l.map(i => i.value))
const publicar = page => page.getByRole('button', { name: 'Publicar na tela inicial' })

test('cadastro: mostra o que está no ar e só libera Publicar quando algo muda', async ({ page }) => {
  await cadastro(page)
  expect(await itensDaTela(page)).toEqual(['Foto sagui-imperador', 'Foto floresta-com-bambu'])
  await expect(page.locator('#tin-estado')).toHaveText('2 de 15. É o que está no ar.')
  await expect(publicar(page)).toBeDisabled()
  await expect(page.locator('#cfg-footer')).toBeHidden()
  await expect(page.locator('#tin-texto .ti-legenda')).toHaveText('Foto sagui-imperador')
  await page.locator('[data-campo="legenda"]').first().fill('Outro nome')
  await expect(page.locator('#tin-texto .ti-legenda')).toHaveText('Outro nome')
  await expect(publicar(page)).toBeEnabled()
  expect((await banco(page)).rpc).toEqual([])
})

test('cadastro: anexa foto e vídeo, nada sobe antes de publicar, e a lista gravada é a da tela', async ({ page }) => {
  await cadastro(page)
  await page.setInputFiles('#tin-arquivos', [FOTO, VIDEO])
  await expect(page.locator('.tin-item')).toHaveCount(4)
  await expect(page.locator('.tin-tipo')).toHaveText(/Vídeo · 1 s/)
  expect((await banco(page)).subiu).toEqual([])
  await page.locator('[data-campo="legenda"]').nth(2).fill('Borboleta')
  await page.locator('[data-campo="credito"]').nth(2).fill('Foto: Fulano')
  await page.locator('[data-campo="credito"]').nth(3).fill('Acervo SEMA')
  await page.locator('[data-campo="foco"]').nth(2).selectOption('alto')
  await publicar(page).click()
  await expect(page.locator('#tin-estado')).toHaveText('4 de 15. É o que está no ar.')
  const b = await banco(page)
  expect(b.subiu.map(s => [s.b, s.tipo])).toEqual([['tela-inicial', 'image/webp'], ['tela-inicial', 'image/webp'], ['tela-inicial', 'video/webm']])
  expect(b.subiu.every(s => s.cache === '31536000' && /^[a-z0-9-]+\.(webp|webm)$/.test(s.nome))).toBe(true)
  expect(b.rpc).toHaveLength(1)
  expect(b.rpc[0][2]).toEqual({ tipo: 'foto', url: NUVEM + b.subiu[0].nome, legenda: 'Borboleta', credito: 'Foto: Fulano', foco: 'alto' })
  expect(b.rpc[0][3]).toEqual({ tipo: 'video', url: NUVEM + b.subiu[2].nome, capa: NUVEM + b.subiu[1].nome, credito: 'Acervo SEMA' })
  // o resto da configuração não foi tocado
  expect(b.dados.governo).toEqual({ nome: 'Governo' })
})

test('cadastro: sem crédito, pergunta antes de publicar', async ({ page }) => {
  await cadastro(page)
  await page.locator('[data-campo="credito"]').first().fill('')
  await publicar(page).click()
  await expect(page.getByRole('alertdialog')).toContainText('sem o nome do autor')
  await page.getByRole('button', { name: 'Voltar e preencher' }).click()
  expect((await banco(page)).rpc).toEqual([])
})

test('cadastro: ordem pelas setas e pela alça; remover apaga o arquivo só depois de publicar', async ({ page }) => {
  await cadastro(page, [...DUAS, { tipo: 'foto', url: NUVEM + 'velha.webp', legenda: 'Velha', credito: 'X' }])
  await page.getByRole('button', { name: 'Mover para antes: Foto floresta-com-bambu' }).click()
  expect(await itensDaTela(page)).toEqual(['Foto floresta-com-bambu', 'Foto sagui-imperador', 'Velha'])
  await page.locator('.tin-item').nth(2).locator('.tin-alca').dragTo(page.locator('.tin-item').nth(0))
  await expect.poll(() => itensDaTela(page)).toEqual(['Velha', 'Foto floresta-com-bambu', 'Foto sagui-imperador'])
  await page.getByRole('button', { name: 'Remover: Velha' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remover' }).click()
  await expect(page.locator('.tin-item')).toHaveCount(2)
  expect((await banco(page)).apagou).toEqual([])
  await publicar(page).click()
  await expect(page.locator('#tin-estado')).toContainText('É o que está no ar')
  const b = await banco(page)
  expect(b.apagou).toEqual(['velha.webp'])
  expect(b.rpc[0].map(i => i.legenda)).toEqual(['Foto floresta-com-bambu', 'Foto sagui-imperador'])
})

test('cadastro: falha no envio ou recusa do banco não perde nada, e a nova tentativa não reenvia', async ({ page }) => {
  await cadastro(page)
  await page.setInputFiles('#tin-arquivos', FOTO)
  await page.locator('[data-campo="credito"]').nth(2).fill('Foto: Fulano')
  await page.evaluate(() => { window.__BANCO.falhar = 'subir' })
  await publicar(page).click()
  await expect(page.getByText('A página de entrada continua como estava')).toBeVisible()
  await expect(page.locator('.tin-item')).toHaveCount(3)
  await page.evaluate(() => { window.__BANCO.falhar = 'rpc' })
  await publicar(page).click()
  await expect(page.getByText('Recusado pelo banco.', { exact: true })).toBeVisible()
  await page.evaluate(() => { window.__BANCO.falhar = '' })
  await publicar(page).click()
  await expect(page.locator('#tin-estado')).toHaveText('3 de 15. É o que está no ar.')
  const b = await banco(page)
  expect(b.subiu).toHaveLength(1)
  expect(b.apagou).toEqual([])
})

// O iPhone só entrega quadro de vídeo depois de tocar: antes disso, nada de loadeddata nem de seeked, e o vídeo fica só com as medidas.
const comoIphone = (page, tocaSozinho) => page.addInitScript(tocaSozinho => {
  const P = HTMLMediaElement.prototype, V = HTMLVideoElement.prototype, tocou = new WeakSet(), ouvir = EventTarget.prototype.addEventListener, pronto = Object.getOwnPropertyDescriptor(P, 'readyState').get, tocar = P.play
  Object.defineProperty(V, 'readyState', { get() { return tocou.has(this) ? pronto.call(this) : Math.min(1, pronto.call(this)) } })
  V.play = function () { if (!tocaSozinho) return Promise.reject(new DOMException('economia de bateria', 'NotAllowedError')); tocou.add(this); return tocar.call(this) }
  V.addEventListener = function (n, f, o) { return ouvir.call(this, n, ['loadeddata', 'canplay', 'seeked'].includes(n) ? e => { if (tocou.has(this)) f(e) } : f, o) }
}, tocaSozinho)

test('cadastro no iPhone: vídeo que só entrega imagem depois de tocar é aceito, com capa', async ({ page }) => {
  await comoIphone(page, true); await cadastro(page)
  await page.setInputFiles('#tin-arquivos', VIDEO)
  await expect(page.locator('.tin-item')).toHaveCount(3)
  await expect(page.locator('.tin-item').nth(2).locator('.tin-mini img')).toHaveAttribute('src', /^blob:/)
  await expect(page.locator('.tin-aviso')).toHaveCount(0)
  await expect(page.locator('.tin-leitor')).toHaveCount(0)
})

test('cadastro: falha passageira ao abrir o vídeo não recusa arquivo bom', async ({ page }) => {
  await page.addInitScript(() => {
    const V = HTMLVideoElement.prototype, src = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src'); let vezes = 0
    Object.defineProperty(V, 'src', { get() { return src.get.call(this) }, set(u) { src.set.call(this, this.className === 'tin-leitor' && !vezes++ ? 'data:video/mp4,nada' : u) } })
  })
  await cadastro(page)
  await page.setInputFiles('#tin-arquivos', VIDEO)
  await expect(page.locator('.tin-item')).toHaveCount(3)
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
})

test('cadastro no iPhone com pouca bateria: o vídeo entra sem capa, avisa e publica', async ({ page }) => {
  await comoIphone(page, false); await cadastro(page)
  await page.setInputFiles('#tin-arquivos', VIDEO)
  await expect(page.locator('.tin-item')).toHaveCount(3, { timeout: 20000 })
  await expect(page.locator('.tin-aviso')).toContainText('não criou a capa')
  await page.locator('[data-campo="credito"]').nth(2).fill('Acervo SEMA')
  await publicar(page).click()
  await expect(page.locator('#tin-estado')).toHaveText('3 de 15. É o que está no ar.')
  const b = await banco(page)
  expect(b.subiu.map(s => s.tipo)).toEqual(['video/webm'])
  expect(b.rpc[0][2].capa).toBeFalsy()
})

test('cadastro: arquivo que não serve é recusado com o motivo, e os bons entram', async ({ page }) => {
  await cadastro(page)
  await page.setInputFiles('#tin-arquivos', [
    { name: 'nota.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') },
    { name: 'ruim.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nada') },
    { name: 'ruim.mp4', mimeType: 'video/mp4', buffer: Buffer.from('nada') },
    { name: 'boa.webp', mimeType: 'image/webp', buffer: fs.readFileSync(FOTO) }])
  const d = page.getByRole('alertdialog')
  await expect(d).toContainText('“nota.pdf” não serve')
  await expect(d).toContainText('“ruim.jpg” não abriu')
  await expect(d).toContainText('“ruim.mp4” não toca neste navegador')
  await expect(page.locator('.tin-item')).toHaveCount(3)
})

test('cadastro: salvar outra aba não desfaz a tela inicial nem perde o que ainda não foi publicado', async ({ page }) => {
  await cadastro(page)
  // outra pessoa publica enquanto esta tela está aberta
  await page.evaluate(u => { window.__BANCO.dados.tela_inicial = { itens: [{ tipo: 'foto', url: u, legenda: 'De outra pessoa' }] } }, LOCAL + 'perereca-kambo.webp')
  await page.locator('[data-campo="legenda"]').first().fill('Rascunho')
  await page.click('[data-aba="identidade"]')
  await page.fill('#f-gov-nome', 'Governo do Acre')
  await page.click('#cfg-salvar')
  await expect(page.getByText('Configurações salvas com sucesso.')).toBeVisible()
  const b = await banco(page)
  expect(b.dados.governo.nome).toBe('Governo do Acre')
  expect(b.dados.tela_inicial.itens[0].legenda).toBe('De outra pessoa')
  await page.getByRole('button', { name: 'Desfazer alterações' }).click()
  await page.click('[data-aba="tela-inicial"]')
  expect((await itensDaTela(page))[0]).toBe('Rascunho')
})

for (const [largura, tema] of [[390, 'claro'], [1366, 'escuro']]) test(`cadastro: cabe em ${largura} px no tema ${tema}`, async ({ page }) => {
  await page.setViewportSize({ width: largura, height: 800 })
  await cadastro(page)
  await page.evaluate(t => document.documentElement.setAttribute('data-tema', t), tema)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  for (const b of await page.locator('.tin-botoes .btn').all()) { const c = await b.boundingBox(); expect(Math.min(c.width, c.height)).toBeGreaterThanOrEqual(24) }
})
