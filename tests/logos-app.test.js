// ── Logos do Governo do Acre e da SEMA nos sete apps de campo (js/logo-justa.js, css/logos-app.css) ──
// Executar: npx playwright test tests/logos-app.test.js   (servidor estático na raiz, porta 5500)
//
// O QUE ESTE TESTE TRAVA, na página real de cada app
// 1. Toda tela de login, senha e PIN mostra as duas logos antes de alguém entrar, no mesmo lugar e tamanho nos sete, sem cobrir nada.
// 2. Elas vêm só do cadastro de Configurações › Logos: trocou lá, trocam; tirou, somem.
// 3. Sem internet, ou se a logo nova não baixar, fica a que está no aparelho.
// 4. A margem do arquivo é cortada e o desenho sai branco, também com fundo cheio, SVG ou logo já branca.
// 5. A foto de campo leva o nome de quem tirou e as duas logos, e elas nunca cobrem o texto da marca d'água nem saem da foto.
// 6. Não existe segunda cópia do código, e os arquivos estão no cache e no build de cada app.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const RAIZ = path.join(__dirname, '..')
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8')
const FIX = path.join(__dirname, 'fixtures')

const APPS = {
  brigadas: { pagina: 'brigada', build: 'app', telas: ['tela-login', 'tela-trocar-senha', 'tela-escolher-brigada', 'tela-bloqueio', 'tela-config-pin'] },
  biomonitor: { pagina: 'biomonitor', build: 'app-biomonitor', telas: ['tela-login', 'tela-trocar-senha', 'tela-bloqueio', 'tela-config-pin'] },
  frota: { pagina: 'frota-app', build: 'app-frota', telas: ['fm-abertura', 'tela-login-frota', 'fm-pin-tela'] },
  agua: { pagina: 'agua-app', build: 'app-agua', telas: ['tela-login', 'tela-trocar-senha', 'tela-bloqueio', 'tela-config-pin'] },
  socio: { pagina: 'socio-app', telas: ['tela-login', 'tela-senha', 'tela-pin'] },
  projetos: { pagina: 'projeto-campo', telas: ['tela-login', 'tela-pin'] },
  pesquisa: { pagina: 'pesquisa-campo', telas: ['tela-login', 'tela-pin'] },
}

// Desenho de 200×100 (2 para 1) no meio de um arquivo de 400×300: a sobra é margem.
const svg = (cor, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">${extra}<rect x="100" y="100" width="200" height="100" fill="${cor}"/></svg>`
const LOGOS = {
  '/logos-teste/acre.svg': svg('#0a5c2b'),
  '/logos-teste/acre-nova.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect x="50" y="140" width="300" height="30" fill="#7a1010"/></svg>`,
  '/logos-teste/sema.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200"><rect x="50" y="50" width="500" height="100" fill="#444"/></svg>`,
  '/logos-teste/fundo-cheio.svg': svg('#0a5c2b', '<rect width="400" height="300" fill="#fff"/>'),
  '/logos-teste/ja-branca.svg': svg('#fff'),
}
const CADASTRO = { governo_url: '/logos-teste/acre.svg', secretaria_url: '/logos-teste/sema.svg' }

// O cadastro do "servidor" fica em localStorage para poder mudar entre uma abertura e outra. null = o servidor não respondeu.
async function abrir(page, pagina, [largura, altura] = [390, 780]) {
  await page.setViewportSize({ width: largura, height: altura })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (LOGOS[u.pathname]) return r.fulfill({ contentType: 'image/svg+xml', body: LOGOS[u.pathname] })
    const f = /leaflet@1\.9\.4\/dist\/(leaflet\.(?:js|css))$/.exec(u.href)
    if (f) return r.fulfill({ path: path.join(FIX, 'vendor', f[1]) })
    return u.origin === new URL(BASE).origin ? r.continue() : r.abort()
  })
  await page.addInitScript(padrao => {
    window.__SEM_SESSAO = true
    if (localStorage.getItem('teste_cadastro') === null) localStorage.setItem('teste_cadastro', JSON.stringify(padrao))
    window.__LOGOS = JSON.parse(localStorage.getItem('teste_cadastro'))
  }, CADASTRO)
  await page.addInitScript({ path: path.join(FIX, 'supabase-falso.js') })
  await page.goto(`${BASE}/pages/${pagina}.html`)
}
const reabrir = async (page, cadastro) => { await page.evaluate(c => localStorage.setItem('teste_cadastro', JSON.stringify(c)), cadastro); await page.reload() }
const guardadas = page => page.evaluate(() => Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('siguc_logos_app') || '{}')).map(([k, v]) => [k, v.u])))

// Mostra uma tela de cada vez e mede as logos e o que está em volta. Sem espera no meio: o app ainda está abrindo e trocaria a tela.
const medir = (page, telas) => page.evaluate(async telas => {
  await Promise.all([...document.querySelectorAll('.logos-faixa img')].map(i => i.decode()))
  const saida = {}
  for (const id of telas) {
    telas.forEach(x => { const e = document.getElementById(x); e.hidden = x !== id; e.classList.toggle('ativa', x === id) }); scrollTo(0, 0)
    const tela = document.getElementById(id), faixa = tela.querySelector('.logos-faixa'); tela.getAnimations().forEach(a => a.finish())   // o Biomonitor entra deslizando
    const f = faixa.getBoundingClientRect()
    const logos = [...faixa.querySelectorAll('img')].map(i => { const r = i.getBoundingClientRect(); return { nome: i.alt, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), abriu: i.complete && i.naturalWidth > 0 } })
    const cobre = [...tela.querySelectorAll('*')].filter(e => !faixa.contains(e) && !e.matches('canvas') && e.getBoundingClientRect().height && e.getBoundingClientRect().top < f.bottom && !e.contains(faixa)).map(e => e.id || e.className)
    saida[id] = { logos, cobre, direita: innerWidth - f.right, rola: document.documentElement.scrollWidth - innerWidth }
  }
  return saida
}, telas)

for (const tamanho of [[390, 780], [320, 568]]) {
  test(`login, senha e PIN dos sete apps mostram as duas logos, no mesmo lugar, a ${tamanho[0]} px`, async ({ browser }) => {
    test.setTimeout(90000)
    const tudo = await Promise.all(Object.entries(APPS).map(async ([nome, a]) => {
      const c = await browser.newContext(), p = await c.newPage()
      await abrir(p, a.pagina, tamanho)
      await p.waitForFunction(() => document.querySelector('.logos-faixa img[src]'), null, { timeout: 30000 })
      const m = await medir(p, a.telas); await c.close(); return [nome, m]
    }))
    const modelo = tudo[0][1]['tela-login'].logos
    expect(modelo.map(l => l.nome)).toEqual(['Governo do Acre', 'Secretaria de Estado do Meio Ambiente'])
    expect(modelo[0].w / modelo[0].h).toBeCloseTo(2, 1)      // a margem do arquivo foi cortada, sem esticar
    expect(modelo[0].x).toBe(22); expect(modelo[1].x + modelo[1].w).toBe(tamanho[0] - 22)
    for (const [nome, telas] of tudo) for (const [id, t] of Object.entries(telas)) {
      expect(t.logos, `${nome}/${id}`).toEqual(modelo)
      expect(t.logos.every(l => l.abriu), `${nome}/${id}: imagem não abriu`).toBe(true)
      expect(t.cobre, `${nome}/${id}: algo encosta nas logos`).toEqual([])
      expect(t.rola, `${nome}/${id}: rola de lado`).toBeLessThanOrEqual(0)
    }
  })
}

test('trocou em Configurações, o app troca; tirou, some; e a mesma logo vale para os outros apps', async ({ page }) => {
  await abrir(page, 'socio-app')
  const acre = page.locator('#tela-login [data-logo=gov]'), sema = page.locator('#tela-login [data-logo=sec]')
  await expect(acre).toBeVisible()
  const antes = await acre.getAttribute('src')
  await reabrir(page, { ...CADASTRO, governo_url: '/logos-teste/acre-nova.svg' })
  await expect.poll(() => guardadas(page)).toEqual({ gov: '/logos-teste/acre-nova.svg', sec: '/logos-teste/sema.svg' })
  expect(await acre.getAttribute('src')).not.toBe(antes)
  const c = await acre.boundingBox(); expect(c.width).toBeLessThanOrEqual(140); expect(c.height).toBeLessThanOrEqual(44)   // logo bem mais larga cabe no mesmo lugar

  await reabrir(page, { ...CADASTRO, governo_url: null })
  await expect.poll(() => guardadas(page)).toEqual({ sec: '/logos-teste/sema.svg' })
  await expect(acre).toBeHidden(); await expect(sema).toBeVisible()
  expect((await sema.boundingBox()).x).toBeGreaterThan(195)   // continua à direita

  // Outro app do mesmo aparelho, sem resposta do servidor: já nasce com a logo guardada
  await page.evaluate(() => localStorage.setItem('teste_cadastro', 'null'))
  await page.goto(`${BASE}/pages/pesquisa-campo.html`)
  await expect(sema).toBeVisible()
})

test('sem internet, ou se a logo nova não baixar, fica a que está no aparelho', async ({ page }) => {
  await abrir(page, 'projeto-campo')
  const acre = page.locator('#tela-login [data-logo=gov]')
  await expect(acre).toBeVisible()
  await reabrir(page, null)
  await expect(acre).toBeVisible()
  await reabrir(page, { ...CADASTRO, governo_url: 'https://fora-do-ar.invalid/logo.png' })
  await page.evaluate(() => logosAtualizar())
  expect(await guardadas(page)).toEqual({ gov: CADASTRO.governo_url, sec: CADASTRO.secretaria_url })
  await expect(acre).toBeVisible()
})

test('a logo sai branca e sem margem com fundo transparente, fundo cheio ou já branca', async ({ page }) => {
  await abrir(page, 'socio-app')
  await page.waitForFunction(() => typeof logoBranca === 'function')
  const r = await page.evaluate(async urls => Object.fromEntries(await Promise.all(urls.map(async u => {
    const i = new Image(); i.src = await logoBranca(u); await i.decode()
    const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0)
    const p = g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data
    return [u, { forma: +(c.width / c.height).toFixed(1), centro: [...p].map(v => v > 200) }]
  }))), ['/logos-teste/acre.svg', '/logos-teste/fundo-cheio.svg', '/logos-teste/ja-branca.svg'])
  for (const [u, v] of Object.entries(r)) expect(v, u).toEqual({ forma: 2, centro: [true, true, true, true] })
})

// Tira a foto pelo mesmo caminho do app e guarda as caixas desenhadas: texto, selo e logos, nesta ordem
const FOTO = {
  agua: ['agua-app', f => { App.coletor = { id: 'c1', nome_completo: 'Maria Aparecida da Silva Souza' }; return processarFotosArquivos([f]) }],
  brigadas: ['brigada', f => { App.brigadista = { id: 'b1', nome_completo: 'Maria Aparecida da Silva Souza' }; App.brigada = { nome: 'Brigada Comunitária da APA Igarapé São Francisco e do seu entorno' }; return bCapturaProcessarArquivo(f, App.brigadista, null, _getContextoFoto()) }],
}
for (const [nome, [pagina, tirar]] of Object.entries(FOTO)) test(`foto de campo (${nome}): leva as logos e o nome de quem tirou, sem cobrir o texto, em pé e deitada`, async ({ page }) => {
  await abrir(page, pagina)
  await page.waitForFunction(() => { const l = logosBrancas(); return l.gov && l.sec })
  await page.evaluate(codigo => { window.__tirar = new Function('return ' + codigo)() }, tirar.toString())
  for (const [w, h] of [[1600, 1200], [1200, 1600], [900, 1600]]) {
    const m = await page.evaluate(async ([w, h]) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').fillRect(0, 0, w, h)
      const arquivo = new File([await new Promise(r => c.toBlob(r, 'image/jpeg'))], 'a.jpg', { type: 'image/jpeg' })
      const P = CanvasRenderingContext2D.prototype, caixa = P.roundRect, imagem = P.drawImage, escrita = P.fillText, caixas = [], textos = []; let logos = 0
      P.roundRect = function (x, y, lw, lh, r) { caixas.push({ x, y, d: x + lw, b: y + lh }); return caixa.call(this, x, y, lw, lh, r) }
      P.drawImage = function (i, ...a) { if (Object.values(logosBrancas()).includes(i.src)) logos++; return imagem.call(this, i, ...a) }
      P.fillText = function (t, ...a) { textos.push(t); return escrita.call(this, t, ...a) }
      bCapturaLimpar()   // a Água aceita uma foto por coleta
      try { await window.__tirar(arquivo) } finally { P.roundRect = caixa; P.drawImage = imagem; P.fillText = escrita }
      return { caixas, logos, textos }
    }, [w, h])
    expect(m.logos, `${w}×${h}`).toBe(2); expect(m.caixas).toHaveLength(3)
    expect(m.textos, `${w}×${h}`).toContain('Maria Aparecida da Silva Souza')
    const [texto, , logos] = m.caixas
    for (const cx of m.caixas) { expect(cx.x).toBeGreaterThanOrEqual(0); expect(cx.y).toBeGreaterThanOrEqual(0); expect(cx.d, `${w}×${h}: sai da foto`).toBeLessThanOrEqual(w); expect(cx.b).toBeLessThanOrEqual(h) }
    expect(logos.x < texto.d && logos.d > texto.x && logos.y < texto.b && logos.b > texto.y, `${w}×${h}: logos sobre o texto`).toBe(false)
  }
})

test('uma cópia só do código, e os arquivos no cache e no build de cada app', () => {
  // Quem pode ler os endereços do cadastro: a peça comum, os relatórios e a tela que cadastra
  const podem = ['js/logo-justa.js', 'js/config-sistema.js', 'js/biomonitor-relatorio-campo.js', 'pages/configuracoes.html', 'pages/privacidade.html']
  const arquivos = ['js', 'pages'].flatMap(d => fs.readdirSync(path.join(RAIZ, d)).filter(f => /\.(js|html)$/.test(f)).map(f => `${d}/${f}`))
  expect(arquivos.filter(f => /governo_url|secretaria_url/.test(ler(f))).sort()).toEqual(podem.sort())
  expect(arquivos.filter(f => /logoParaBranco|logos_cache/.test(ler(f)))).toEqual([])
  const sw = ler('pwa/sw.js')
  for (const [nome, a] of Object.entries(APPS)) {
    const html = ler(`pages/${a.pagina}.html`)
    expect((html.match(/class="logos-faixa" data-logos-app/g) || []).length, nome).toBe(a.telas.length)
    expect(html, nome).toContain('logosNoApp()')
    // tela nova de bloqueio também precisa da faixa
    expect((html.match(/class="[^"]*(?<![\w-])(lock|lock-screen|bio-lock|fm-login-tela|fm-pin-tela|fab)(?![\w-])[^"]*"/g) || []).filter(c => !c.includes('com-logos')), nome).toEqual([])
    const shell = sw.match(new RegExp(`\\n  ${nome}: \\[([\\s\\S]*?)\\n  \\]`))[1]
    for (const f of ['/js/logo-justa.js', '/css/logos-app.css']) expect(shell, `${nome}: ${f}`).toContain(`'${f}'`)
    if (a.build) for (const f of ['logo-justa.js', 'logos-app.css']) expect(ler(`${a.build}/scripts/build-www.mjs`), `${a.build}: ${f}`).toContain(f)
  }
})
