// ── Pesquisa em campo e consulta pública (migrations 403 e 404) ──
// Executar: npx playwright test tests/pesquisa-campo.test.js --config scripts/visual/pw.config.js   (servidor estático na raiz, porta 5500)
// A regra é do banco (supabase/tests/pesquisa/local/30_campo.sql). Aqui: o app sem internet, o portal e a página pública.
const { test, expect } = require('@playwright/test')
const fs = require('node:fs')
const crypto = require('node:crypto')

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500'
const CHROMIUM_PATH = '/opt/pw-browsers/chromium'
if (fs.existsSync(CHROMIUM_PATH)) test.use({ launchOptions: { executablePath: CHROMIUM_PATH } })
const sha = t => crypto.createHash('sha256').update(t).digest('hex')
const dia = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA')
const foto = (page, n) => process.env.PESQ_FOTOS ? page.screenshot({ path: `${process.env.PESQ_FOTOS}/${n}.png`, fullPage: true }) : null

const CRED = [{ id: 'c1', numero: 'AAP/SEMA-AC/2026/0012-01', nome: 'Pessoa Um', funcao: 'responsavel', situacao: 'valida', token: 'tok1' }, { id: 'c2', numero: 'AAP/SEMA-AC/2026/0012-02', nome: 'Bolsista Dois', funcao: 'bolsista', situacao: 'valida', token: 'tok2', equipe_id: 'e2' }]
const PESQ = { id: 'p1', numero: 'PESQ/1', titulo: 'Peixes do igarapé', uc: 'Parque de Teste', instituicao: 'Universidade', responsavel: 'Pessoa Um', aap_numero: 'AAP/SEMA-AC/2026/0012', validade: dia(100), suspensa: false, coleta: true, sisbio: '1-1' }
const IDA = { id: 'i1', inicio: dia(0), fim: dia(2), local: 'Trilha norte', situacao: 'confirmada', participantes: ['c1'] }
const PACOTE = { em: new Date().toISOString(), minhas: [{ ...PESQ, campo: { credenciais: CRED, idas: [IDA] } }],
  confiro: [{ ...PESQ, credenciais: CRED.map(({ token, ...c }) => ({ ...c, resumo: sha(token) })), idas: [{ ...IDA }] }] }

async function abrirApp(page, { pacote = PACOTE, erros = {}, qr = null } = {}) {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.context().grantPermissions(['geolocation'])
  await page.context().setGeolocation({ latitude: -9.975, longitude: -67.81, accuracy: 6 })
  const rede = { on: true }
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (u.hostname === 'supabase.falso') return rede.on ? r.fulfill({ status: 200, body: '' }) : r.abort()
    return u.origin === new URL(BASE).origin ? r.continue() : r.abort()
  })
  await page.addInitScript(([pacote, erros, qr]) => {
    window.__rpc = []
    window._sigucEnvPromise = Promise.resolve({ supabaseUrl: 'http://supabase.falso', supabaseKey: 'k' }); window.loadEnv = () => window._sigucEnvPromise
    const sessao = { user: { id: 'u1' }, access_token: 't', expires_at: 4102444800 }
    let logado = sessionStorage.getItem('log') === '1'
    const linha = t => ({ select: () => linha(t), eq: () => linha(t), maybeSingle: async () => ({ data: t === 'pesquisadores' ? { nome_completo: 'Pessoa Um', ativo: true } : null }) })
    window.supabase = { createClient: () => ({ from: linha,
      auth: { getSession: async () => ({ data: { session: logado ? sessao : null } }), signInWithPassword: async () => { logado = true; sessionStorage.setItem('log', '1'); return { data: { session: sessao }, error: null } }, signOut: async () => { logado = false; sessionStorage.removeItem('log'); return {} }, onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: async (fn, args) => { if (fn === 'pesq_app_pacote') return { data: pacote, error: null }; window.__rpc.push([fn, args]); return erros[fn] ? { data: null, error: { message: erros[fn] } } : { data: 'ok', error: null } } }) }
    if (qr) { window.BarcodeDetector = class { static async getSupportedFormats() { return ['qr_code'] } async detect() { return [{ rawValue: qr }] } }; navigator.mediaDevices.getUserMedia = async () => new MediaStream() }
  }, [pacote, erros, qr])
  await page.goto(`${BASE}/pages/pesquisa-campo.html`)
  await page.locator('#login-email').fill('p@x.invalid'); await page.locator('#login-senha').fill('x'); await page.locator('#btn-login').click()
  await expect(page.locator('#pin-dica')).toContainText('Crie um PIN')
  await pin(page); await expect(page.locator('#pin-dica')).toContainText('de novo'); await pin(page)
  await expect(page.locator('#home-dados')).toContainText('Dados de')
  await page.evaluate(() => document.querySelectorAll('.guia-convite [data-guia-fechar], .guia-convite button').forEach(b => /agora|não|fechar/i.test(b.textContent + b.ariaLabel) && b.click()))
  return rede
}
const pin = async page => { for (const n of '1234') await page.locator(`.pin-key[data-v="${n}"]`).click(); }
const chamadas = page => page.evaluate(() => window.__rpc)

test('sem internet: credencial abre, coleta e entrada ficam no aparelho e sobem quando o sinal volta', async ({ page }) => {
  const erros = []; page.on('pageerror', e => erros.push(e.message))
  const rede = await abrirApp(page)
  await foto(page, 'app-inicio')
  rede.on = false
  await page.locator('[data-a="credencial"]').click()
  await expect(page.locator('.pq-sit')).toHaveText('Válida'); await expect(page.locator('.cr-qr svg')).toBeVisible()
  await page.locator('#cr-quem').selectOption('c2'); await expect(page.locator('.cr-nome')).toHaveText('Bolsista Dois')
  await foto(page, 'app-credencial')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.locator('#btn-voltar').click()
  await page.locator('[data-a="entrada"]').click(); await expect(page.locator('[data-a="saida"]')).toBeVisible()
  await page.locator('[data-a="coleta"]').click()
  await expect(page.locator('[name=lat]')).toHaveValue('-9.975')
  await page.locator('#f-coleta [type=submit]').click(); await expect(page.locator('#f-coleta .pq-erro')).toContainText('nome comum')
  await page.locator('[name=nome_cientifico]').fill('Astyanax sp.'); await page.locator('[name=ameacada]').check()
  await foto(page, 'app-coleta')
  await page.locator('#f-coleta [type=submit]').click()
  await expect(page.locator('#badge-fila')).toHaveText('2')
  expect(await chamadas(page)).toEqual([])
  rede.on = true
  await page.locator('[data-tela="tela-fila"]').click(); await page.locator('#btn-enviar-agora').click()
  await expect(page.locator('#fila-sub')).toHaveText('Tudo enviado')
  const c = await chamadas(page)
  expect(c.map(x => x[0])).toEqual(['pesq_ida_marcar', 'pesq_coleta_salvar'])
  expect(c[1][1].p).toMatchObject({ pesquisa_id: 'p1', ida_id: 'i1', lat: -9.975, lng: -67.81, precisao: 6, ameacada: true, coletor: 'Pessoa Um' })
  await page.locator('#btn-enviar-agora').click(); expect(await chamadas(page)).toHaveLength(2)     // enviado não vai de novo
  expect(erros).toEqual([])
})

test('registro recusado pelo banco fica no aparelho com o motivo', async ({ page }) => {
  await abrirApp(page, { erros: { pesq_ida_marcar: 'pesquisa: confira a data e a hora do aparelho.' } })
  await page.locator('[data-a="entrada"]').click()
  await page.locator('[data-tela="tela-fila"]').click()
  await expect(page.locator('#fila-lista .pq-erro')).toHaveText('Confira a data e a hora do aparelho.')
  await expect(page.locator('#fila-sub')).toContainText('1 no aparelho')
})

test('gestor: lê o QR, vê a situação e registra; número digitado também acha', async ({ page }) => {
  await abrirApp(page, { pacote: { ...PACOTE, minhas: null }, qr: 'https://x.invalid/pages/validar-aap.html?c=tok2' })
  await page.locator('#btn-conferir').click(); await page.locator('#cf-cam').click()
  await expect(page.locator('#det .pq-tit').first()).toHaveText('Bolsista Dois')
  await expect(page.locator('#det')).toContainText('Não há ida a campo confirmada para esta pessoa hoje')
  await foto(page, 'app-conferir')
  await page.locator('button[value="0"]').click(); await expect(page.locator('#cf-reg .pq-erro')).toBeVisible()
  await page.locator('[name=obs]').fill('Estava coletando sem licença'); await page.locator('button[value="0"]').click()
  await expect.poll(async () => (await chamadas(page))[0]?.[1].p).toMatchObject({ credencial_id: 'c2', regular: false, lat: -9.975 })
  await page.locator('#btn-conferir').click(); await page.locator('#cf-num').fill('2026/0012-01'); await page.locator('#cf-form [type=submit]').click()
  await expect(page.locator('#det .pq-tit').first()).toHaveText('Pessoa Um')
  await page.locator('#btn-voltar').click(); await page.locator('#btn-conferir').click(); await page.locator('#cf-num').fill('2026/9999-01'); await page.locator('#cf-form [type=submit]').click()
  await expect(page.locator('#cf-erro')).toContainText('não encontrado')
})

test('QR de fora não vale, credencial vence sozinha no aparelho e sair apaga os dados', async ({ page }) => {
  const velho = { ...PACOTE, em: new Date(Date.now() - 5 * 864e5).toISOString(), minhas: [{ ...PACOTE.minhas[0], validade: dia(-1) }] }
  await abrirApp(page, { pacote: velho, qr: 'https://x.invalid/pages/validar-aap.html?c=inventado' })
  await expect(page.locator('#home-aviso')).toContainText('mais de 3 dias')
  await page.locator('#btn-conferir').click(); await page.locator('#cf-cam').click(); await expect(page.locator('#cf-erro')).toContainText('não encontrada')
  await page.locator('#btn-voltar').click(); await page.locator('[data-a="credencial"]').click(); await expect(page.locator('.pq-sit')).toHaveText('Vencida')
  await page.locator('#btn-voltar').click(); await page.locator('[data-tela="tela-config"]').click(); await page.locator('#btn-sair').click(); await page.locator('#btn-sair').click()
  await expect(page.locator('#tela-login')).toBeVisible()
  expect(await page.evaluate(() => cfg('pacote'))).toBeNull()
})

// ── página pública e QR da credencial ──
async function publico(page, pagina, rpcs) {
  await page.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort())
  await page.addInitScript(rpcs => { window.loadEnv = window.loadEnv || (() => Promise.resolve({ supabaseUrl: 'http://x', supabaseKey: 'k' })); window._sigucEnvPromise = Promise.resolve({ supabaseUrl: 'http://x', supabaseKey: 'k' })
    window.supabase = { createClient: () => ({ rpc: async f => ({ data: rpcs[f] ?? null, error: null }), functions: { invoke: async () => ({ data: null }) }, auth: { getSession: async () => ({ data: { session: null } }) }, from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: null }) }) }) }) }) } }, rpcs)
  await page.goto(`${BASE}/pages/${pagina}`)
}
test('consulta pública: busca sem acento, filtro por UC no endereço e texto sempre escapado', async ({ page }) => {
  const erros = []; page.on('pageerror', e => erros.push(e.message))
  await page.setViewportSize({ width: 390, height: 800 })
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: { ucs: [{ id: 'a', nome: 'Antimary' }, { id: 'b', nome: 'Chandless' }],
    estudos: [...Array(35)].map((_, i) => ({ id: 'e' + i, titulo: i ? 'Estudo ' + i : 'Pássaros <img src=x onerror="window.__x=1">', autores: 'Autor', ano: 2000 + (i % 20), ucs: ['a'] })),
    pesquisas: [{ id: 'p', titulo: 'Peixes', resumo: 'Resumo público', instituicao: 'Universidade', ano: 2026, situacao: 'Em andamento', ucs: ['b'], relatorio: true }] } })
  await expect(page.locator('#pp-conta')).toHaveText('36 resultados, 1 com o texto completo aberto'); await expect(page.locator('#pp-lista li')).toHaveCount(30)
  await foto(page, 'publica')
  await page.locator('#pp-mais').click(); await expect(page.locator('#pp-lista li')).toHaveCount(36)
  await page.locator('#pp-q').fill('passaros'); await expect(page.locator('#pp-conta')).toHaveText('1 resultado')
  await page.locator('#pp-q').fill(''); await page.locator('#pp-uc').selectOption('b'); await expect(page.locator('[data-rel]')).toBeVisible()
  expect(page.url()).toContain('uc=b')
  expect(await page.evaluate(() => [window.__x, document.documentElement.scrollWidth <= innerWidth])).toEqual([undefined, true]); expect(erros).toEqual([])
})
test('consulta pública: ler na fonte, pedir o que não está aberto, citação e endereço próprio do estudo', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin })
  await page.setViewportSize({ width: 390, height: 800 })
  const dados = { email: 'acervo@exemplo.org', ucs: [{ id: 'a', nome: 'Antimary' }], pesquisas: [], estudos: [
    { id: 'e1', titulo: 'Aves do parque', autores: 'SILVA, A.', ano: 2020, ucs: ['a'], referencia: 'Biota Neotropica, v. 10, 2020', link: 'https://x.org/1', acesso: 'aberto' },
    { id: 'e2', titulo: 'Estudo fechado', autores: 'SOUZA, B.', ano: 2019, ucs: ['a'], link: 'https://x.org/2', acesso: 'restrito' },
    { id: 'e3', titulo: 'Estudo sem endereço', autores: 'LIMA, C.', ano: 2010, ucs: ['a'], referencia: 'Dissertação (mestrado), UFAC' }] }
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: dados })
  const li = n => page.locator('#pp-lista li').nth(n)
  await foto(page, 'publica-acesso')
  await expect(li(0).getByRole('link', { name: 'Ler o estudo' })).toHaveAttribute('href', 'https://x.org/1'); await expect(li(0)).not.toContainText('Pedir')
  await expect(li(1).getByRole('link', { name: 'Ver na revista' })).toBeVisible(); await expect(li(1)).toContainText('acesso restrito'); await expect(li(2)).toContainText('Não encontramos o texto completo')
  expect(decodeURIComponent(await li(2).getByRole('link', { name: 'Pedir à SEMA/AC' }).getAttribute('href'))).toContain('LIMA, C. Estudo sem endereço. Dissertação (mestrado), UFAC.')
  await li(0).getByRole('button').click(); await expect(li(0).getByRole('button')).toHaveText('Citação copiada')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('SILVA, A. Aves do parque. Biota Neotropica, v. 10, 2020. Disponível em: https://x.org/1')
  await page.locator('#pp-tipo').selectOption('aberto'); await expect(page.locator('#pp-lista li')).toHaveCount(1)
  await page.locator('#pp-tipo').selectOption(''); await page.getByRole('link', { name: 'Estudo fechado' }).click()
  await expect(page.locator('#pp-lista li')).toHaveCount(1); expect(page.url()).toContain('estudo=e2')
  await page.reload(); await expect(page.locator('#pp-lista li')).toHaveCount(1)
  await page.getByRole('button', { name: 'Ver todos' }).click(); await expect(page.locator('#pp-lista li')).toHaveCount(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
test('consulta pública: assunto, mapa e destaque escolhem a lista', async ({ page }) => {
  const erros = []; page.on('pageerror', e => erros.push(e.message)); await page.emulateMedia({ reducedMotion: 'reduce' })
  const A = { id: 'a', nome: 'Floresta Estadual do Antimary' }, B = { id: 'b', nome: 'UC sem desenho no mapa' }, e = (id, titulo, ucs, assuntos, x) => ({ id, titulo, autores: 'Autor', ano: 2015, ucs, assuntos, ...x })
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: { ucs: [A, B], pesquisas: null, estudos: [e('e1', 'Primatas', ['a'], ['mamiferos', 'manejo']), e('e2', 'Sapos', ['b'], ['repteis']), e('e3', 'Cidade', ['a'], []),
    e('cd0cfef2-8d91-427b-9f9b-aeef3cf07fa0', 'Large mammals', ['b'], ['mamiferos'], { acesso: 'aberto', link: 'https://x.org/3' }), e('73802582-f705-404e-9d9f-a026adf05e8d', 'Bamboo', ['b'], ['bambu'])] } })
  const li = page.locator('#pp-lista li')
  await expect(page.locator('#pp-resumo')).toHaveText('5 estudos, 1 com o texto completo aberto.')
  await expect(page.locator('#pp-temas button')).toHaveCount(4); await expect(page.locator('[data-as=mamiferos]')).toContainText('2 estudos'); await expect(page.locator('#pp-destaques a')).toHaveCount(1)   // só o que está aberto
  await expect(page.locator('#pp-mapa circle')).toHaveCount(1); await expect(page.locator('#pp-ucs button')).toHaveCount(2)
  await page.locator('[data-as=mamiferos]').click(); await expect(li).toHaveCount(2); await expect(page.locator('#pp-titulo')).toHaveText('Mamíferos'); await expect(page.locator('#pp-titulo')).toBeFocused(); await expect(page.locator('#pp-titulo')).toBeInViewport(); expect(page.url()).toContain('assunto=mamiferos')
  await page.reload(); await expect(li).toHaveCount(2); await expect(page.locator('#pp-assunto')).toHaveValue('mamiferos')
  await page.locator('#pp-ucs [data-uc=a]').click(); await expect(li).toHaveCount(2); await expect(page.locator('#pp-uc')).toHaveValue('a'); await expect(page.locator('#pp-assunto')).toHaveValue(''); await expect(page.locator('circle.on')).toHaveCount(1)
  await page.locator('#pp-limpar').click(); await expect(li).toHaveCount(5); await expect(page.locator('#pp-limpar')).toBeHidden()
  await page.locator('#pp-q').fill('mamíferos'); await page.locator('#pp-q').press('Enter'); await expect(li).toHaveCount(2); await expect(page.locator('#pp-titulo')).toBeInViewport()
  await page.locator('#pp-destaques a').click(); await expect(li).toHaveCount(1); await expect(page.locator('.pp-abre')).toBeHidden(); expect(page.url()).toContain('estudo=cd0cfef2')
  await page.locator('#pp-todos').click(); await expect(li).toHaveCount(2); await expect(page.locator('.pp-abre')).toBeVisible()
  await page.evaluate(() => SigucTema.definir('escuro')); expect(await page.locator('#pp-q').evaluate(i => [getComputedStyle(i).color, getComputedStyle(i).backgroundColor])).toEqual(['rgb(14, 26, 19)', 'rgb(255, 255, 255)'])   // o campo fica branco no verde, nos dois temas
  const fotos = await page.evaluate(() => Promise.all([...document.querySelectorAll('main img')].map(i => { const n = new Image(); n.src = i.src; return n.decode().then(() => '', () => i.src) }))); expect(fotos.join('')).toBe(''); expect(erros).toEqual([])
})
// O movimento acompanha a rolagem (css/pesquisas-movimento.css): o que se move termina inteiro na tela, texto nunca some e quem pede menos movimento não vê nenhum.
const MOV = { ucs: [{ id: 'a', nome: 'Floresta Estadual do Antimary' }, { id: 'b', nome: 'Parque Estadual Chandless' }], pesquisas: null, estudos: ['d63ce5e5-1969-4ec1-a08e-cab9c4f04916', 'cd0cfef2-8d91-427b-9f9b-aeef3cf07fa0', '73802582-f705-404e-9d9f-a026adf05e8d']
  .map((id, i) => ({ id, titulo: 'Estudo ' + i, autores: 'Autor', ano: 2015, ucs: [i ? 'a' : 'b'], assuntos: [['repteis'], ['mamiferos'], ['bambu', 'manejo']][i], acesso: 'aberto', link: 'https://x.org/' + i })) }
for (const [w, h] of [[390, 800], [1280, 800], [1920, 1300]]) test(`consulta pública: movimento ao rolar termina com tudo à vista (${w} px)`, async ({ page }) => {
  const erros = []; page.on('pageerror', e => erros.push(e.message)); await page.setViewportSize({ width: w, height: h })
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: MOV }); await expect(page.locator('#pp-mapa circle')).toHaveCount(2)
  const css = (s, p) => page.locator(s).first().evaluate((e, p) => getComputedStyle(e)[p], p), para = (s, bloco) => page.locator(s).first().evaluate((e, bloco) => e.scrollIntoView({ block: bloco, behavior: 'instant' }), bloco)
  // antes de chegar, o mapa ainda não foi desenhado; com ele no meio da tela, está inteiro
  expect(await css('.pp-m-b', 'scale')).toBe('0'); expect(await css('.pp-m-ac', 'strokeDashoffset')).toBe('1px')
  await para('#pp-mapa', 'center'); await expect.poll(() => css('.pp-m-ac', 'strokeDashoffset')).toBe('0px'); await expect.poll(() => page.locator('.pp-m-b').evaluateAll(l => l.map(e => getComputedStyle(e).scale).join())).toMatch(/^(none|1),(none|1)$/)
  await para('.pp-temas button:last-child', 'end'); await expect.poll(() => page.locator('.pp-temas .pp-foto').evaluateAll(l => l.every(e => /^inset\(0(px|%)/.test(getComputedStyle(e).clipPath)))).toBe(true)
  // cartas: a de baixo cobre a de cima; a coberta volta para a frente com o foco do teclado
  await page.locator('.pp-comece').evaluate(e => scrollTo({ top: e.getBoundingClientRect().bottom + scrollY - innerHeight + 40, behavior: 'instant' }))
  const naFrente = n => page.locator('.pp-comece a').nth(n).evaluate(e => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) })
  if (h === 800) { await expect.poll(() => naFrente(2)).toBe(true); expect(await naFrente(1)).toBe(false); await page.locator('.pp-comece a').nth(2).focus(); await page.keyboard.press('Shift+Tab'); await expect.poll(() => naFrente(1)).toBe(true) }
  // no pé da página a foto do convite está aberta por inteiro, mesmo em tela alta
  await page.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' })); await expect.poll(() => css('.pp-convite figure', 'clipPath')).toMatch(/^inset\(0(px|%)\)/)
  expect(await page.evaluate(() => [...document.querySelectorAll('.pp h1, .pp h2, .pp p, .pp b, .pp small, .pp label')].filter(e => e.checkVisibility() && getComputedStyle(e).opacity !== '1').length)).toBe(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0); expect(erros).toEqual([])
})
test('consulta pública: quem pede menos movimento vê a página parada e inteira', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.setViewportSize({ width: 1280, height: 800 })
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: MOV }); await expect(page.locator('#pp-mapa circle')).toHaveCount(2)
  expect(await page.evaluate(() => document.querySelector('.pp').getAnimations({ subtree: true }).length)).toBe(0); expect(await page.locator('.pp-comece a').first().evaluate(e => getComputedStyle(e).position)).toBe('static')
  expect(await page.locator('.pp-m-b').first().evaluate(e => getComputedStyle(e).scale)).toBe('none')
})
test('consulta pública: capa ilustrada muda por estudo, é sempre a mesma, e a verdadeira vence', async ({ page }) => {
  const erros = [], pedidos = []; page.on('pageerror', e => erros.push(e.message)); page.on('request', r => pedidos.push(r.url()))
  const e = (id, assuntos, x) => ({ id, titulo: 'Título <i>' + id + '</i>', autores: 'SOUZA, B.; LIMA, C.', ano: 2015, ucs: ['a'], assuntos, ...x }), temas = ['manejo', 'aguas', 'plantas', 'bambu', 'aves', 'repteis', 'mamiferos', 'insetos']
  const dados = { ucs: [{ id: 'a', nome: 'Floresta Estadual do Antimary' }], pesquisas: [], estudos: [...temas.flatMap(t => [e(t + '1', [t]), e(t + '2', [t])]), e('nada', []), e('pdf', ['aves'], { pdf: { motivo: 'sema', tamanho: 9e5, capa: true } })] }
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: dados }); await expect(page.locator('#pp-mapa circle')).toHaveCount(1)
  const li = page.locator('#pp-lista li'), arte = () => page.locator('.pp-ilus svg').evaluateAll(l => l.map(s => s.innerHTML))
  await expect(li).toHaveCount(18); await expect(page.locator('.pp-ilus')).toHaveCount(17); await expect(li.filter({ hasText: 'Título <i>pdf</i>' }).locator('button.pp-capa img')).toHaveCount(1)   // PDF liberado: capa de verdade
  const a1 = await arte(); expect(new Set(a1).size).toBe(17); expect(a1.join('')).not.toMatch(/NaN|undefined/)
  await expect(li.filter({ hasText: 'Título <i>nada</i>' }).locator('.pcp em')).toHaveText('Antimary'); await expect(li.filter({ hasText: 'Título <i>nada</i>' }).locator('.pcp path')).toHaveCount(5)   // sem assunto: contorno da unidade
  expect(pedidos.filter(u => /\.webp/.test(u) && !/data\/pesquisas\//.test(u))).toEqual([])
  await page.reload(); await expect(page.locator('#pp-mapa circle')).toHaveCount(1); await expect(li).toHaveCount(18); expect(await arte()).toEqual(a1)
  await expect(li.first().getByRole('link')).toHaveCount(1); await expect(li.first().locator('a.pp-capa')).toHaveAttribute('tabindex', '-1')   // decorativa: uma parada só por estudo
  await page.locator('a.pp-capa').first().click(); await expect(li).toHaveCount(1); expect(page.url()).toContain('estudo='); await expect(page.locator('.pcp-g b')).toContainText('Título <i>'); await expect(page.locator('.pcp-g small')).toHaveText('SOUZA, B.; LIMA, C.')
  for (const w of [360, 700, 1280]) { await page.setViewportSize({ width: w, height: 800 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0) }
  expect(erros).toEqual([])
})
test('consulta pública: ler o PDF na página, aumentar a letra e baixar', async ({ page }) => {
  const erros = []; page.on('pageerror', e => erros.push(e.message)); await page.setViewportSize({ width: 390, height: 800 })
  const pg = n => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Contents 9 0 R /Resources << >> >>`, N = 6, cont = '0 0 0 rg 0 0 300 400 re f'
  const o = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${[...Array(N)].map((_, i) => i + 3 + ' 0 R').join(' ')}] /Count ${N} >>`, ...[...Array(N)].map(pg), `<< /Length ${cont.length} >>\nstream\n${cont}\nendstream`]
  let t = '%PDF-1.4\n'; const pos = o.map((x, i) => { const p = t.length; t += `${i + 1} 0 obj\n${x}\nendobj\n`; return p }), xr = t.length
  t += `xref\n0 ${o.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer << /Size ${o.length + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`
  await publico(page, 'pesquisas-publicas.html', { pesquisa_banco_publico: { ucs: [{ id: 'a', nome: 'Antimary' }], pesquisas: [], estudos: [{ id: 'e1', titulo: 'Estudo <b>x</b>', autores: 'A', ano: 2020, ucs: ['a'], link: 'https://x.org/1', acesso: 'resumo', pdf: { motivo: 'licenca', licenca: 'cc-by', tamanho: 2097152, capa: true } }, { id: 'e2', titulo: 'Sem PDF', autores: 'B', ano: 2019, ucs: ['a'], pdf: null }] } })
  await page.route('**/falso.pdf', r => r.fulfill({ contentType: 'application/pdf', body: Buffer.from(t, 'latin1') }))
  await page.evaluate(() => { window.__inv = []; const f = { invoke: async (n, a) => { window.__inv.push([n, a.body]); if (a.body.capas) return { data: { capas: { e1: 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=' } } }; return { data: { url: '/falso.pdf', baixar: '/falso.pdf?download' } } } }; db = new Proxy(db, { get: (o, k) => k === 'functions' ? f : o[k] }) })
  await page.locator('#pp-q').fill('x'); await page.locator('#pp-q').fill('')
  await expect(page.locator('button.pp-capa')).toHaveCount(1); await expect(page.locator('button.pp-capa img')).toHaveAttribute('src', /^data:/); await foto(page, 'publico-capa'); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expect(await page.evaluate(() => window.__inv.splice(0).filter(x => x[1].capas).at(-1))).toEqual(['pesquisa-relatorio-publico', { capas: ['e1'] }])
  await page.locator('button.pp-capa').click(); await expect(page.locator('dialog.lp')).toBeVisible(); await page.keyboard.press('Escape'); await page.evaluate(() => { window.__inv.length = 0 })
  await page.locator('#pp-q').fill('Estudo <b>x')
  await expect(page.locator('#pp-lista li')).toContainText('Licença CC BY'); await expect(page.locator('#pp-lista li')).not.toContainText('Não encontramos'); await expect(page.locator('[data-baixar]')).toContainText('2,0 MB')
  await page.locator('#pp-tipo').selectOption('aberto'); await page.getByRole('button', { name: 'Ler aqui', exact: true }).click()
  const lp = page.locator('dialog.lp'); await expect(lp.locator('.lp-pag')).toHaveText('1 de 6'); await expect(lp.locator('.lp-tit')).toHaveText('Estudo <b>x</b>'); await expect(lp.locator('canvas').first()).toBeVisible()
  expect(await page.evaluate(() => window.__inv)).toEqual([['pesquisa-relatorio-publico', { estudo: 'e1' }]])
  await expect.poll(() => lp.locator('canvas').first().evaluate(c => [...c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data])).toEqual([0, 0, 0, 255])
  expect(await lp.locator('canvas').count()).toBeLessThan(6); expect(await lp.locator('[data-fechar]').evaluate(b => getComputedStyle(b).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)'); await foto(page, 'leitor')
  await lp.locator('.lp-corpo').evaluate(c => c.scrollTo(0, c.scrollHeight)); await expect(lp.locator('.lp-pag')).toHaveText(/[56] de 6/); await expect(lp.locator('.lp-folha').last().locator('canvas')).toBeVisible(); await expect(lp.locator('.lp-folha').first().locator('canvas')).toHaveCount(0)
  const w = await lp.locator('.lp-folha').first().evaluate(f => f.offsetWidth); await lp.locator('[data-z="1"]').click(); expect(await lp.locator('.lp-folha').first().evaluate(f => f.offsetWidth)).toBeGreaterThan(w)
  await page.keyboard.press('Escape'); await expect(lp).toHaveCount(0); await expect(page.locator('.pp-acoes [data-ler]')).toBeFocused(); expect(erros).toEqual([])
})
test('QR da credencial: situação em destaque e validade no dia certo', async ({ page }) => {
  await publico(page, 'validar-aap.html?c=tok', { buscar_credencial_por_token: { nome: 'Pessoa Um', situacao: 'suspensa', titulo: 'Peixes', uc: 'Parque', aap_numero: 'AAP', validade: '2027-08-31', numero: 'AAP-01', coleta: false } })
  await expect(page.locator('.status-badge')).toHaveText('Credencial suspensa'); await expect(page.locator('#conteudo')).toContainText('31/08/2027')
})
